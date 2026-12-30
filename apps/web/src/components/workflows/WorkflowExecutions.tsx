import type {WorkflowExecution} from '@plunk/db';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  EmptyState,
  LoadingState,
} from '@plunk/ui';
import {CircleStop, Workflow} from 'lucide-react';
import {type ComponentProps, useState} from 'react';
import {toast} from 'sonner';

import {pluralize} from '../../lib/format';
import {useRefreshExecutions, useWorkflowExecutions} from '../../lib/hooks/useWorkflowExecutions';
import {errorText, network} from '../../lib/network';
import {DateTooltip} from '../DateTooltip';
import {Pagination} from '../data-table';

const STATUS_VARIANTS: Record<WorkflowExecution['status'], ComponentProps<typeof Badge>['variant']> = {
  RUNNING: 'default',
  WAITING: 'warning',
  COMPLETED: 'success',
  EXITED: 'neutral',
  FAILED: 'destructive',
  CANCELLED: 'neutral',
};

const HEADERS = ['Contact', 'Status', 'Current step', 'Started'];

type Cancelling = {scope: 'all'} | {scope: 'one'; executionId: string; email: string};

/** Who went through the workflow and where they are, with a way to stop them. */
export function WorkflowExecutions({workflowId, activeCount}: {workflowId: string; activeCount: number}) {
  const [page, setPage] = useState(1);
  const [cancelling, setCancelling] = useState<Cancelling | null>(null);
  const {data, isLoading} = useWorkflowExecutions(workflowId, page);
  const refresh = useRefreshExecutions(workflowId);

  const cancel = async () => {
    if (!cancelling) return;
    try {
      if (cancelling.scope === 'all') {
        const {cancelled} = await network.fetch<{cancelled: number}>(
          'POST',
          `/workflows/${workflowId}/executions/cancel-all`,
        );
        toast.success(`Canceled ${pluralize(cancelled, 'execution')}`);
      } else {
        await network.fetch('DELETE', `/workflows/${workflowId}/executions/${cancelling.executionId}`);
        toast.success('Execution canceled');
      }
      void refresh();
    } catch (error) {
      toast.error(errorText(error, 'Couldn’t cancel. Try again.'));
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>Workflow executions</CardTitle>
            <CardDescription>View and manage all executions of this workflow</CardDescription>
          </div>
          {activeCount > 0 && (
            <Button variant="outline" onClick={() => setCancelling({scope: 'all'})}>
              Cancel all active ({activeCount})
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <LoadingState />
        ) : !data?.executions.length ? (
          <EmptyState
            icon={Workflow}
            title="No executions yet"
            description="This workflow hasn't been executed yet. Enable it to start processing contacts."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-neutral-50 border-b border-neutral-200">
                <tr>
                  {HEADERS.map(header => (
                    <th
                      key={header}
                      className="px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider"
                    >
                      {header}
                    </th>
                  ))}
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-neutral-200">
                {data.executions.map(execution => (
                  <tr key={execution.id} className="hover:bg-hover transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-neutral-900">
                      {execution.contact.email}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <Badge variant={STATUS_VARIANTS[execution.status]}>{execution.status}</Badge>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-500">
                      {execution.currentStep?.name ?? '-'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-500">
                      <DateTooltip date={execution.startedAt} />
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      {(execution.status === 'RUNNING' || execution.status === 'WAITING') && (
                        <Button
                          variant="destructiveGhost"
                          size="sm"
                          onClick={() =>
                            setCancelling({scope: 'one', executionId: execution.id, email: execution.contact.email})
                          }
                        >
                          Cancel
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          page={page}
          totalPages={data?.totalPages}
          onPrevious={page > 1 ? () => setPage(page - 1) : undefined}
          onNext={data && page < data.totalPages ? () => setPage(page + 1) : undefined}
        />
      </CardContent>

      {cancelling && (
        <ConfirmDialog
          open
          onOpenChange={open => !open && setCancelling(null)}
          onConfirm={cancel}
          icon={CircleStop}
          title={cancelling.scope === 'all' ? 'Cancel every active execution?' : 'Cancel this execution?'}
          description={
            cancelling.scope === 'all' ? (
              <>
                Stops this workflow for <strong>{pluralize(activeCount, 'contact')}</strong> currently in it. They
                won&apos;t receive any remaining emails or actions. This can&apos;t be undone.
              </>
            ) : (
              <>
                Stops this workflow for <strong>{cancelling.email}</strong>. They won&apos;t receive any remaining
                emails or actions from it. This can&apos;t be undone.
              </>
            )
          }
          confirmText={
            cancelling.scope === 'all' ? `Cancel ${pluralize(activeCount, 'execution')}` : 'Cancel execution'
          }
          cancelText="Keep running"
          variant="destructive"
        />
      )}
    </Card>
  );
}
