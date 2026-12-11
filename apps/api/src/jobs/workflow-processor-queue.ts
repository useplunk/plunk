/**
 * Runs queued workflow steps: delayed steps, the end of a trailing delay, and WAIT_FOR_EVENT
 * timeouts.
 */

import type {WorkflowStepJobData} from '@plunk/types';

import {WorkflowExecutionService} from '../services/WorkflowExecutionService.js';

import {defineJob} from './job.js';
import {workflowQueue} from './queues.js';

export const workflowJob = defineJob<WorkflowStepJobData>({
  queue: workflowQueue,
  process: async job => {
    const {executionId, stepId, type, stepExecutionId} = job.data;

    if (type === 'timeout') {
      if (!stepExecutionId) {
        throw new Error('stepExecutionId is required for timeout jobs');
      }
      await WorkflowExecutionService.processTimeout(executionId, stepId, stepExecutionId);
    } else if (type === 'delay-end') {
      await WorkflowExecutionService.processDelayEnd(executionId, stepId);
    } else {
      await WorkflowExecutionService.processStepExecution(executionId, stepId);
    }
  },
  settings: {concurrency: 10},
});
