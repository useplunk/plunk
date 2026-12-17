import type {Workflow, WorkflowExecution, WorkflowStep, WorkflowStepExecution, WorkflowTransition} from '@plunk/db';

import type {ContactFieldType} from './contact.js';

/**
 * Workflow entry throttle: `throttle` on a workflow, the same option as `delivery.throttle`
 * on POST /v1/send, applied to entering the workflow.
 */

/** A workflow's throttle as the API returns and accepts it */
export interface WorkflowThrottle {
  /** At most one entry per window, e.g. "24h"; null means once per key value */
  window: string | null;
  /** Field the window is counted separately for, e.g. "event.orgId"; null counts per contact */
  key: string | null;
}

/** A workflow's throttle after the request is parsed */
export interface WorkflowThrottleOptions {
  /** Window length in seconds; null holds each key value forever */
  windowSeconds: number | null;
  /** Field path counted separately; null counts per contact */
  key: string | null;
}

/**
 * Workflow with all steps, transitions, and template details
 * Used for workflow editor and detailed workflow views
 */
export interface WorkflowWithDetails extends Workflow {
  steps: Array<
    WorkflowStep & {
      template?: {id: string; name: string} | null;
      outgoingTransitions: WorkflowTransition[];
      incomingTransitions: WorkflowTransition[];
    }
  >;
}

/**
 * Workflow execution with full context
 * Used for execution details and monitoring
 */
export interface WorkflowExecutionWithDetails extends WorkflowExecution {
  workflow: Workflow;
  contact: {id: string; email: string};
  currentStep?: WorkflowStep | null;
  stepExecutions: WorkflowStepExecution[];
}

/** GET /workflows: each with how big it is and how often it ran */
export type WorkflowListItem = Workflow & {_count: {steps: number; executions: number}};

/** GET /workflows/:id/executions */
export interface WorkflowExecutionsResponse {
  executions: (WorkflowExecution & {
    contact: {id: string; email: string};
    currentStep: Pick<WorkflowStep, 'id' | 'name' | 'type'> | null;
  })[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/** A field a workflow's conditions and templates can read. */
export interface WorkflowField {
  /** A field reference: `contact.email`, `contact.data.plan`, `event.orderId`. */
  field: string;
  type: ContactFieldType;
  category: string;
}

/** GET /workflows/fields */
export interface WorkflowFieldsResponse {
  /** The names alone, from before fields had types */
  fields: string[];
  typedFields: WorkflowField[];
  count: number;
}
