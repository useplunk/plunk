import {beforeEach, describe, expect, it} from 'vitest';
import {StepExecutionStatus, WorkflowStepType} from '@plunk/db';
import {WorkflowExecutionService} from '../WorkflowExecutionService';
import {factories, getPrismaClient} from '../../../../../test/helpers';

describe('WorkflowExecutionService', () => {
  let projectId: string;
  const prisma = getPrismaClient();

  beforeEach(async () => {
    const {project} = await factories.createUserWithProject();
    projectId = project.id;
  });

  describe('processTimeout', () => {
    it('leaves a wait alone when its event arrived before the timeout fired', async () => {
      const {workflow, steps} = await factories.createWorkflowWithSteps(projectId, [
        {type: WorkflowStepType.WAIT_FOR_EVENT, timeout: 3600},
      ]);

      const contact = await factories.createContact({projectId});
      const execution = await factories.createWorkflowExecution(workflow.id, contact.id);

      const stepExecution = await prisma.workflowStepExecution.create({
        data: {
          executionId: execution.id,
          stepId: steps[0].id,
          status: StepExecutionStatus.WAITING,
          startedAt: new Date(),
        },
      });

      // Event arrives - mark step as completed
      await prisma.workflowStepExecution.update({
        where: {id: stepExecution.id},
        data: {
          status: StepExecutionStatus.COMPLETED,
          completedAt: new Date(),
        },
      });

      // Try to process timeout - should be no-op
      await WorkflowExecutionService.processTimeout(execution.id, steps[0].id, stepExecution.id);

      // Verify step execution is still completed (not reprocessed)
      const updatedStepExecution = await prisma.workflowStepExecution.findUnique({
        where: {id: stepExecution.id},
      });

      expect(updatedStepExecution?.status).toBe(StepExecutionStatus.COMPLETED);
    });
  });
});
