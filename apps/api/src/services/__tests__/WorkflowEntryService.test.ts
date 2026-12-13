import {beforeEach, describe, expect, it} from 'vitest';
import {WorkflowExecutionStatus} from '@plunk/db';
import {WorkflowSchemas} from '@plunk/shared';
import {EventService} from '../EventService';
import {WorkflowEntryService} from '../WorkflowEntryService';
import {WorkflowService} from '../WorkflowService';
import {factories, getPrismaClient} from '../../../../../test/helpers';

describe('Workflow entry throttle', () => {
  const prisma = getPrismaClient();
  let projectId: string;

  beforeEach(async () => {
    const {project} = await factories.createUserWithProject();
    projectId = project.id;
  });

  async function throttledWorkflow(throttle: {windowSeconds: number | null; key: string | null}) {
    const workflow = await factories.createWorkflow({projectId, enabled: true, allowReentry: true});
    const updated = await prisma.workflow.update({
      where: {id: workflow.id},
      data: {throttleWindowSeconds: throttle.windowSeconds, throttleKey: throttle.key},
    });
    const trigger = await prisma.workflowStep.findFirstOrThrow({where: {workflowId: workflow.id, type: 'TRIGGER'}});
    return {workflow: updated, triggerId: trigger.id};
  }

  async function finishRuns(workflowId: string) {
    await prisma.workflowExecution.updateMany({
      where: {workflowId},
      data: {status: WorkflowExecutionStatus.COMPLETED},
    });
  }

  async function expireClaims(workflowId: string) {
    await prisma.throttleClaim.updateMany({
      where: {key: {startsWith: `wf:${workflowId}:`}},
      data: {expiresAt: new Date(Date.now() - 1000)},
    });
  }

  describe('enter', () => {
    it('starts one run when the same event arrives five times at once', async () => {
      const {workflow, triggerId} = await throttledWorkflow({windowSeconds: 86400, key: null});
      const contact = await factories.createContact({projectId});

      const results = await Promise.all(
        Array.from({length: 5}, () => WorkflowEntryService.enter(workflow, contact.id, triggerId, {})),
      );

      expect(results.filter(r => r.entered)).toHaveLength(1);
      expect(await prisma.workflowExecution.count({where: {workflowId: workflow.id}})).toBe(1);
    });

    it('refuses within the window and writes nothing', async () => {
      const {workflow, triggerId} = await throttledWorkflow({windowSeconds: 86400, key: null});
      const contact = await factories.createContact({projectId});

      await WorkflowEntryService.enter(workflow, contact.id, triggerId, {});
      await finishRuns(workflow.id);
      const claimsBefore = await prisma.throttleClaim.findMany({where: {projectId}});

      const second = await WorkflowEntryService.enter(workflow, contact.id, triggerId, {});

      expect(second.entered).toBe(false);
      if (!second.entered && second.refusal.reason === 'throttled') {
        expect(second.refusal.nextAllowedAt!.getTime()).toBeGreaterThan(Date.now() + 86000 * 1000);
      } else {
        throw new Error('expected a throttled refusal');
      }
      expect(await prisma.workflowExecution.count({where: {workflowId: workflow.id}})).toBe(1);
      expect(await prisma.throttleClaim.findMany({where: {projectId}})).toEqual(claimsBefore);
    });

    it('lets the contact in again once the window has passed', async () => {
      const {workflow, triggerId} = await throttledWorkflow({windowSeconds: 3600, key: null});
      const contact = await factories.createContact({projectId});

      await WorkflowEntryService.enter(workflow, contact.id, triggerId, {});
      await finishRuns(workflow.id);
      await expireClaims(workflow.id);

      const again = await WorkflowEntryService.enter(workflow, contact.id, triggerId, {});

      expect(again.entered).toBe(true);
    });

    it('keeps a contact out while an earlier run is waiting, even after the window', async () => {
      const {workflow, triggerId} = await throttledWorkflow({windowSeconds: 3600, key: null});
      const contact = await factories.createContact({projectId});

      await WorkflowEntryService.enter(workflow, contact.id, triggerId, {});
      await prisma.workflowExecution.updateMany({
        where: {workflowId: workflow.id},
        data: {status: WorkflowExecutionStatus.WAITING},
      });
      await expireClaims(workflow.id);

      const again = await WorkflowEntryService.enter(workflow, contact.id, triggerId, {});

      expect(again).toEqual({entered: false, refusal: {reason: 'in-progress'}});
    });

    it('counts each value of the key field separately', async () => {
      const {workflow, triggerId} = await throttledWorkflow({windowSeconds: 86400, key: 'event.orgId'});
      const contact = await factories.createContact({projectId});

      const acme = await WorkflowEntryService.enter(workflow, contact.id, triggerId, {orgId: 'acme'});
      await finishRuns(workflow.id);
      const globex = await WorkflowEntryService.enter(workflow, contact.id, triggerId, {orgId: 'globex'});
      await finishRuns(workflow.id);
      const acmeAgain = await WorkflowEntryService.enter(workflow, contact.id, triggerId, {orgId: 'acme'});

      expect([acme.entered, globex.entered, acmeAgain.entered]).toEqual([true, true, false]);
    });

    it('counts a non-persistent tracked field by its value', async () => {
      const {workflow} = await throttledWorkflow({windowSeconds: 86400, key: 'event.orgId'});
      await prisma.workflow.update({
        where: {id: workflow.id},
        data: {triggerType: 'EVENT', triggerConfig: {eventName: 'org.invited'}},
      });
      const contact = await factories.createContact({projectId});

      const invite = async (orgId: string) => {
        await EventService.trackEvent(projectId, 'org.invited', contact.id, undefined, {
          orgId: {value: orgId, persistent: false},
        });
        await finishRuns(workflow.id);
        return prisma.workflowExecution.count({where: {workflowId: workflow.id}});
      };

      expect([await invite('acme'), await invite('acme'), await invite('globex')]).toEqual([1, 1, 2]);
    });

    it('reads the key from contact data', async () => {
      const {workflow, triggerId} = await throttledWorkflow({windowSeconds: 86400, key: 'data.plan'});
      const contact = await factories.createContact({projectId, data: {plan: 'pro'}});

      const pro = await WorkflowEntryService.enter(workflow, contact.id, triggerId, {});
      await finishRuns(workflow.id);
      const proAgain = await WorkflowEntryService.enter(workflow, contact.id, triggerId, {});
      await prisma.contact.update({where: {id: contact.id}, data: {data: {plan: 'team'}}});
      const team = await WorkflowEntryService.enter(workflow, contact.id, triggerId, {});

      expect([pro.entered, proAgain.entered, team.entered]).toEqual([true, false, true]);
    });

    it('counts per contact when the key field is missing', async () => {
      const {workflow, triggerId} = await throttledWorkflow({windowSeconds: 86400, key: 'event.orgId'});
      const contact = await factories.createContact({projectId});

      const first = await WorkflowEntryService.enter(workflow, contact.id, triggerId, {});
      await finishRuns(workflow.id);
      const second = await WorkflowEntryService.enter(workflow, contact.id, triggerId, {other: 1});

      expect([first.entered, second.entered]).toEqual([true, false]);
    });

    it('enters once per key value when there is no window', async () => {
      const {workflow, triggerId} = await throttledWorkflow({windowSeconds: null, key: 'event.period'});
      const contact = await factories.createContact({projectId});

      const october = await WorkflowEntryService.enter(workflow, contact.id, triggerId, {period: '2026-10'});
      await finishRuns(workflow.id);
      const octoberAgain = await WorkflowEntryService.enter(workflow, contact.id, triggerId, {period: '2026-10'});
      const november = await WorkflowEntryService.enter(workflow, contact.id, triggerId, {period: '2026-11'});

      expect([october.entered, octoberAgain.entered, november.entered]).toEqual([true, false, true]);
      expect(octoberAgain).toMatchObject({refusal: {reason: 'throttled', nextAllowedAt: null}});
    });

    it('keeps "every time" letting a contact in while an earlier run waits', async () => {
      const workflow = await factories.createWorkflow({projectId, enabled: true, allowReentry: true});
      const trigger = await prisma.workflowStep.findFirstOrThrow({where: {workflowId: workflow.id, type: 'TRIGGER'}});
      const contact = await factories.createContact({projectId});

      await WorkflowEntryService.enter(workflow, contact.id, trigger.id, {});
      await prisma.workflowExecution.updateMany({
        where: {workflowId: workflow.id},
        data: {status: WorkflowExecutionStatus.WAITING},
      });
      const again = await WorkflowEntryService.enter(workflow, contact.id, trigger.id, {});

      expect(again.entered).toBe(true);
      expect(await prisma.throttleClaim.count({where: {projectId}})).toBe(0);
    });
  });

  describe('WorkflowService', () => {
    it('answers a throttled manual start with 409 and when it may run again', async () => {
      const {workflow} = await throttledWorkflow({windowSeconds: 86400, key: null});
      const contact = await factories.createContact({projectId});

      await WorkflowService.startExecution(projectId, workflow.id, contact.id);
      await finishRuns(workflow.id);

      await expect(WorkflowService.startExecution(projectId, workflow.id, contact.id)).rejects.toThrow(
        /throttled for this contact until/,
      );
    });

    it('turns re-entry on when a throttle is set, and returns it in the same shape', async () => {
      const workflow = await WorkflowService.create(projectId, {
        name: 'Usage warning',
        eventName: 'usage.high',
        throttle: WorkflowSchemas.update.parse({throttle: {window: '24h', key: 'event.orgId'}}).throttle,
      });

      expect(workflow.allowReentry).toBe(true);
      expect(WorkflowService.throttleOf(workflow)).toEqual({window: '1d', key: 'event.orgId'});
    });

    it('refuses a throttle together with allowReentry: false', async () => {
      await expect(
        WorkflowService.create(projectId, {
          name: 'Conflicting',
          eventName: 'usage.high',
          allowReentry: false,
          throttle: WorkflowSchemas.update.parse({throttle: '24h'}).throttle,
        }),
      ).rejects.toThrow(/needs re-entry/);
    });

    it('clears the throttle when re-entry is turned off or the throttle is set to null', async () => {
      const {workflow} = await throttledWorkflow({windowSeconds: 3600, key: null});

      const off = await WorkflowService.update(projectId, workflow.id, {allowReentry: false});
      expect([off.throttleWindowSeconds, off.throttleKey]).toEqual([null, null]);

      await WorkflowService.update(projectId, workflow.id, WorkflowSchemas.update.parse({throttle: '1h'}));
      const cleared = await WorkflowService.update(projectId, workflow.id, {throttle: null});
      expect(cleared.allowReentry).toBe(true);
      expect(WorkflowService.throttleOf(cleared)).toBeNull();
    });

    it('keeps the throttle when only the name changes', async () => {
      const {workflow} = await throttledWorkflow({windowSeconds: 3600, key: 'event.orgId'});

      const renamed = await WorkflowService.update(projectId, workflow.id, {name: 'Renamed'});

      expect(WorkflowService.throttleOf(renamed)).toEqual({window: '1h', key: 'event.orgId'});
    });

    it('copies the throttle when duplicating', async () => {
      const {workflow} = await throttledWorkflow({windowSeconds: 600, key: null});

      const copy = await WorkflowService.duplicate(projectId, workflow.id);

      expect(WorkflowService.throttleOf(copy)).toEqual({window: '10m', key: null});
    });

    it('releases its claims when the workflow is deleted', async () => {
      const {workflow, triggerId} = await throttledWorkflow({windowSeconds: null, key: 'event.period'});
      const contact = await factories.createContact({projectId});
      await WorkflowEntryService.enter(workflow, contact.id, triggerId, {period: '2026-10'});
      await finishRuns(workflow.id);

      await WorkflowService.delete(projectId, workflow.id);

      expect(await prisma.throttleClaim.count({where: {projectId}})).toBe(0);
    });
  });
});
