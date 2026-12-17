import {CampaignStatus, WorkflowExecutionStatus} from '@plunk/db';
import {beforeEach, describe, expect, it} from 'vitest';

import {scheduledQueue} from '../../jobs/queues';
import {ProjectService} from '../ProjectService';
import {ProjectStatusService} from '../ProjectStatusService';
import {QueueService} from '../QueueService';
import {factories, getPrismaClient} from '../../../../../test/helpers';

describe('ProjectStatusService', () => {
  const prisma = getPrismaClient();
  let projectId: string;
  let otherProjectId: string;

  beforeEach(async () => {
    projectId = (await factories.createUserWithProject()).project.id;
    otherProjectId = (await factories.createUserWithProject()).project.id;
  });

  const projectState = async (id = projectId) =>
    prisma.project.findUniqueOrThrow({where: {id}, select: {disabled: true, disabledReason: true}});

  async function createExecution(forProjectId: string, status: WorkflowExecutionStatus) {
    const workflow = await factories.createWorkflow({projectId: forProjectId});
    const contact = await factories.createContact({projectId: forProjectId});
    return prisma.workflowExecution.create({data: {workflowId: workflow.id, contactId: contact.id, status}});
  }

  const executionOf = async (executionId: string) =>
    prisma.workflowExecution.findUniqueOrThrow({where: {id: executionId}});

  const campaignStatus = async (id: string) => (await prisma.campaign.findUniqueOrThrow({where: {id}})).status;

  describe('reason precedence', () => {
    it('does not let a failed renewal relabel a project disabled for abuse', async () => {
      await ProjectStatusService.pause(projectId, 'PHISHING_DETECTED');

      expect(await ProjectStatusService.pause(projectId, 'PAYMENT_FAILED')).toBe('outranked');
      expect(await projectState()).toEqual({disabled: true, disabledReason: 'PHISHING_DETECTED'});

      // So paying the invoice cannot re-enable it
      expect(await ProjectStatusService.resume(projectId, ['PAYMENT_FAILED'])).toBe(false);
      expect((await projectState()).disabled).toBe(true);
    });

    it('records abuse on a project already paused for payment', async () => {
      await ProjectStatusService.pause(projectId, 'PAYMENT_FAILED');

      expect(await ProjectStatusService.pause(projectId, 'EMAIL_REPUTATION')).toBe('paused');
      expect(await projectState()).toEqual({disabled: true, disabledReason: 'EMAIL_REPUTATION'});
    });

    it('reports a repeated pause for the same reason as already paused', async () => {
      expect(await ProjectStatusService.pause(projectId, 'PAYMENT_FAILED')).toBe('paused');
      expect(await ProjectStatusService.pause(projectId, 'PAYMENT_FAILED')).toBe('already');
    });

    it('lets card verification move between its own two reasons, but not over a payment pause', async () => {
      expect(await ProjectStatusService.pause(projectId, 'CARD_VERIFICATION_REQUIRED')).toBe('paused');
      expect(await ProjectStatusService.pause(projectId, 'CARD_VERIFICATION_FAILED')).toBe('paused');
      expect((await projectState()).disabledReason).toBe('CARD_VERIFICATION_FAILED');

      await ProjectStatusService.pause(otherProjectId, 'PAYMENT_FAILED');
      expect(await ProjectStatusService.pause(otherProjectId, 'CARD_VERIFICATION_FAILED')).toBe('outranked');
    });

    it('never lifts a manual disable that has no recorded reason', async () => {
      await prisma.project.update({where: {id: projectId}, data: {disabled: true, disabledReason: null}});

      expect(await ProjectStatusService.pause(projectId, 'PAYMENT_FAILED')).toBe('outranked');
      expect(await ProjectStatusService.resume(projectId, ['PAYMENT_FAILED'])).toBe(false);
    });
  });

  it('makes a disable visible to the next request instead of after the cache expires', async () => {
    expect((await ProjectService.id(projectId))?.disabled).toBe(false);

    await ProjectStatusService.pause(projectId, 'MANUAL');
    expect((await ProjectService.id(projectId))?.disabled).toBe(true);

    await ProjectStatusService.resume(projectId, ['MANUAL']);
    expect((await ProjectService.id(projectId))?.disabled).toBe(false);
  });

  describe('a pause for abuse stops everything the project had planned, for good', () => {
    it('cancels every workflow execution still in progress', async () => {
      const waiting = await createExecution(projectId, WorkflowExecutionStatus.WAITING);
      const running = await createExecution(projectId, WorkflowExecutionStatus.RUNNING);

      await ProjectStatusService.pause(projectId, 'EMAIL_REPUTATION');

      for (const execution of [waiting, running]) {
        const after = await executionOf(execution.id);
        expect(after.status).toBe(WorkflowExecutionStatus.CANCELLED);
        expect(after.exitReason).toBe('Project disabled');
        expect(after.completedAt).not.toBeNull();
      }
    });

    it('leaves finished executions and other projects alone', async () => {
      const completed = await createExecution(projectId, WorkflowExecutionStatus.COMPLETED);
      const elsewhere = await createExecution(otherProjectId, WorkflowExecutionStatus.WAITING);

      await ProjectStatusService.pause(projectId, 'PHISHING_DETECTED');

      expect((await executionOf(completed.id)).status).toBe(WorkflowExecutionStatus.COMPLETED);
      expect((await executionOf(elsewhere.id)).status).toBe(WorkflowExecutionStatus.WAITING);
    });

    it('cancels scheduled campaigns and drops their timers', async () => {
      const scheduledFor = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const scheduled = await factories.createScheduledCampaign(projectId, scheduledFor, {
        status: CampaignStatus.SCHEDULED,
      });
      await QueueService.scheduleCampaign(scheduled.id, scheduledFor);
      const draft = await factories.createCampaign({projectId});
      const elsewhere = await factories.createScheduledCampaign(otherProjectId, scheduledFor, {
        status: CampaignStatus.SCHEDULED,
      });

      await ProjectStatusService.pause(projectId, 'MANUAL');

      expect(await campaignStatus(scheduled.id)).toBe(CampaignStatus.CANCELLED);
      const timers = await scheduledQueue.getDelayed();
      expect(timers.some(job => job.data.campaignId === scheduled.id)).toBe(false);
      expect(await campaignStatus(draft.id)).toBe(CampaignStatus.DRAFT);
      expect(await campaignStatus(elsewhere.id)).toBe(CampaignStatus.SCHEDULED);
    });
  });

  it('a payment pause only holds sending, so what is planned can still run once the customer pays', async () => {
    const execution = await createExecution(projectId, WorkflowExecutionStatus.WAITING);
    const scheduled = await factories.createScheduledCampaign(projectId, new Date(Date.now() + 86400000), {
      status: CampaignStatus.SCHEDULED,
    });

    await ProjectStatusService.pause(projectId, 'PAYMENT_FAILED');

    expect((await executionOf(execution.id)).status).toBe(WorkflowExecutionStatus.WAITING);
    expect(await campaignStatus(scheduled.id)).toBe(CampaignStatus.SCHEDULED);
  });
});
