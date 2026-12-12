import {WorkflowExecutionStatus, WorkflowStepType} from '@plunk/db';
import {beforeEach, describe, expect, it, vi} from 'vitest';

import {WorkflowExecutionService} from '../WorkflowExecutionService';
import {factories, getPrismaClient} from '../../../../../test/helpers';

vi.mock('../QueueService', () => ({
  QueueService: {
    queueWorkflowStep: vi.fn(async () => ({id: 'mock-job-id'})),
    queueWorkflowTimeout: vi.fn(async () => ({id: 'mock-timeout-job-id'})),
    cancelWorkflowTimeout: vi.fn(async () => true),
  },
}));

const prisma = getPrismaClient();

/** An UPDATE_CONTACT step writes its configured values as given, over the contact's data. */
describe('UPDATE_CONTACT step', () => {
  let projectId: string;

  beforeEach(async () => {
    const {project} = await factories.createUserWithProject();
    projectId = project.id;
  });

  /** Runs one UPDATE_CONTACT step with these updates; returns the contact's data afterwards. */
  async function runUpdate(data: Record<string, unknown>, updates: Record<string, unknown>) {
    const contact = await factories.createContact({projectId, data});
    const workflow = await factories.createWorkflow({projectId});
    const step = await factories.createWorkflowStep({
      workflowId: workflow.id,
      type: WorkflowStepType.UPDATE_CONTACT,
      config: {updates},
    });
    const execution = await prisma.workflowExecution.create({
      data: {
        workflowId: workflow.id,
        contactId: contact.id,
        status: WorkflowExecutionStatus.RUNNING,
        currentStepId: step.id,
      },
    });

    await WorkflowExecutionService.processStepExecution(execution.id, step.id);

    return (await prisma.contact.findUniqueOrThrow({where: {id: contact.id}})).data;
  }

  it('sets new values and keeps the fields it does not name', async () => {
    expect(await runUpdate({plan: 'free', company: 'Acme'}, {plan: 'pro'})).toEqual({plan: 'pro', company: 'Acme'});
  });

  it('clears a field set to an empty string', async () => {
    expect(await runUpdate({plan: 'free'}, {plan: ''})).toEqual({plan: ''});
  });

  it('stores null as given', async () => {
    expect(await runUpdate({plan: 'free'}, {plan: null})).toEqual({plan: null});
  });
});
