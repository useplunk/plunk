import type {WorkflowExecution} from '@plunk/db';
import type {WorkflowExecutionsResponse} from '@plunk/types';
import useSWR, {useSWRConfig} from 'swr';

const endpoint = (workflowId: string) => `/workflows/${workflowId}/executions`;

/** One page of a workflow's executions, newest first. */
export function useWorkflowExecutions(workflowId: string, page: number) {
  return useSWR<WorkflowExecutionsResponse>(`${endpoint(workflowId)}?page=${page}&pageSize=20`, {
    revalidateOnFocus: false,
    keepPreviousData: true,
  });
}

/** How many contacts are part way through a workflow, kept current. */
export function useActiveExecutionCount(workflowId: string | undefined): number {
  const options = {revalidateOnFocus: false, refreshInterval: 10000};
  const key = (status: WorkflowExecution['status']) =>
    workflowId ? `${endpoint(workflowId)}?page=1&pageSize=1&status=${status}` : null;

  const {data: running} = useSWR<WorkflowExecutionsResponse>(key('RUNNING'), options);
  const {data: waiting} = useSWR<WorkflowExecutionsResponse>(key('WAITING'), options);

  return (running?.total ?? 0) + (waiting?.total ?? 0);
}

/** Refetches everything shown about a workflow's executions, after changing them. */
export function useRefreshExecutions(workflowId: string) {
  const {mutate} = useSWRConfig();
  return () => mutate(key => typeof key === 'string' && key.startsWith(`${endpoint(workflowId)}?`));
}
