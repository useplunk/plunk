import type {Workflow} from '@plunk/db';
import type {WorkflowSchemas} from '@plunk/shared';
import type {WorkflowWithDetails} from '@plunk/types';
import {toast} from 'sonner';

import {errorText, network} from '../../lib/network';
import {workflowProblems} from '../../lib/workflowGraph';

/** Enables a workflow, unless it is incomplete, or disables it. Tells the user how it went. */
export async function setWorkflowEnabled(workflowId: string, enabled: boolean): Promise<void> {
  try {
    if (enabled) {
      const {steps} = await network.fetch<WorkflowWithDetails>('GET', `/workflows/${workflowId}`);
      const problems = workflowProblems(steps);
      if (problems.length > 0) {
        toast.error(
          <div>
            <div className="font-semibold mb-1">Cannot enable workflow</div>
            <ProblemList problems={problems} className="text-sm" />
          </div>,
          {duration: 8000},
        );
        return;
      }
    }

    await network.fetch<Workflow, typeof WorkflowSchemas.update>('PATCH', `/workflows/${workflowId}`, {enabled});
    toast.success(`Workflow ${enabled ? 'enabled' : 'disabled'}`);
  } catch (error) {
    toast.error(errorText(error, 'Couldn’t change the workflow. Try again.'));
  }
}

export function ProblemList({problems, className = ''}: {problems: string[]; className?: string}) {
  return (
    <ul className={`list-disc list-inside ${className}`}>
      {problems.map(problem => (
        <li key={problem}>{problem}</li>
      ))}
    </ul>
  );
}
