/**
 * Job data for executing a workflow step
 * Used by: workflowQueue worker
 */
export interface WorkflowStepJobData {
  executionId: string;
  stepId: string;
  type?: 'process-step' | 'timeout' | 'delay-end';
  stepExecutionId?: string; // For timeout jobs, reference to the step execution
}
