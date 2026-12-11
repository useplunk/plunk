import type {Workflow, WorkflowStep} from '@plunk/db';
import signale from 'signale';

import {prisma} from '../database/prisma.js';
import {redis} from '../database/redis.js';

import {Keys} from './keys.js';
import {type EntryResult, WorkflowEntryService} from './WorkflowEntryService.js';
import {WorkflowExecutionService} from './WorkflowExecutionService.js';

const ENABLED_CACHE_SECONDS = 300;

interface TriggerRef {
  id: string;
  eventName: string;
}

type StartableWorkflow = Pick<Workflow, 'id' | 'projectId' | 'allowReentry' | 'throttleWindowSeconds' | 'throttleKey'> & {
  steps: Pick<WorkflowStep, 'id' | 'type'>[];
};

/** Starts and resumes workflow runs: what an event does to workflows, and the manual start. */
export class WorkflowTriggerService {
  /**
   * Start the workflows the event triggers for the contact, then resume the contact's runs
   * waiting for it. Workflows run per contact, so an event without one does neither.
   */
  public static async onEvent(
    projectId: string,
    eventName: string,
    contactId: string | undefined,
    data: Record<string, unknown> | undefined,
  ): Promise<void> {
    if (!contactId) {
      return;
    }

    const triggered = (await this.enabledTriggers(projectId)).filter(trigger => trigger.eventName === eventName);

    for (const trigger of triggered) {
      try {
        await this.startFromEvent(projectId, trigger.id, contactId, data);
      } catch (error) {
        signale.error(`[WORKFLOW] Error starting workflow ${trigger.id}:`, error);
      }
    }

    await WorkflowExecutionService.handleEvent(projectId, eventName, contactId, data);
  }

  /**
   * Enter the contact into the workflow and run it from its trigger step. `run` settles when
   * the run stops for the first time (finished, or waiting on a delay or an event).
   */
  public static async start(
    workflow: StartableWorkflow,
    contactId: string,
    context: Parameters<typeof WorkflowEntryService.enter>[3],
  ): Promise<{entry: EntryResult; run: Promise<void>}> {
    const triggerStep = workflow.steps.find(step => step.type === 'TRIGGER');

    if (!triggerStep) {
      throw new Error(`Workflow ${workflow.id} has no trigger step`);
    }

    const entry = await WorkflowEntryService.enter(workflow, contactId, triggerStep.id, context);
    const run = entry.entered
      ? WorkflowExecutionService.processStepExecution(entry.execution.id, triggerStep.id)
      : Promise.resolve();

    return {entry, run};
  }

  /** Call after creating, enabling, disabling or retriggering a workflow, so events see the change. */
  public static async invalidate(projectId: string): Promise<void> {
    try {
      await redis.del(Keys.Workflow.enabled(projectId));
    } catch (error) {
      signale.warn('[WORKFLOW] Failed to invalidate the enabled workflows cache:', error);
    }
  }

  private static async startFromEvent(
    projectId: string,
    workflowId: string,
    contactId: string,
    data: Record<string, unknown> | undefined,
  ): Promise<void> {
    // Read fresh rather than from the cache, so the entry rules are current and a workflow
    // disabled since it was cached does not start
    const workflow = await prisma.workflow.findFirst({
      where: {id: workflowId, projectId, enabled: true},
      include: {steps: {where: {type: 'TRIGGER'}, select: {id: true, type: true}}},
    });

    // Never run a workflow against a contact from another project
    const contact = await prisma.contact.findFirst({where: {id: contactId, projectId}, select: {id: true}});

    if (!workflow || !contact) {
      return;
    }

    const {entry, run} = await this.start(workflow, contactId, data);

    if (entry.entered) {
      signale.info(`[WORKFLOW] Started workflow ${workflowId} execution ${entry.execution.id} for contact ${contactId}`);
    }

    await run;
  }

  /** The project's enabled event-triggered workflows, cached since every tracked event reads them. */
  private static async enabledTriggers(projectId: string): Promise<TriggerRef[]> {
    const cacheKey = Keys.Workflow.enabled(projectId);

    try {
      const cached = await redis.get(cacheKey);
      if (cached) {
        return JSON.parse(cached) as TriggerRef[];
      }
    } catch (error) {
      signale.warn('[WORKFLOW] Failed to read the enabled workflows cache:', error);
    }

    const workflows = await prisma.workflow.findMany({
      where: {projectId, enabled: true, triggerType: 'EVENT'},
      select: {id: true, triggerConfig: true},
    });

    const triggers: TriggerRef[] = workflows.flatMap(workflow => {
      const config = workflow.triggerConfig;
      const eventName =
        config && typeof config === 'object' && !Array.isArray(config) && typeof config.eventName === 'string'
          ? config.eventName
          : null;
      return eventName ? [{id: workflow.id, eventName}] : [];
    });

    try {
      await redis.setex(cacheKey, ENABLED_CACHE_SECONDS, JSON.stringify(triggers));
    } catch (error) {
      signale.warn('[WORKFLOW] Failed to cache the enabled workflows:', error);
    }

    return triggers;
  }
}
