import type {Workflow} from '@plunk/db';
import type {WorkflowSchemas} from '@plunk/shared';
import {Badge, Button, DropdownMenuSeparator, EmptyState} from '@plunk/ui';
import {Clock, Copy, Plus, Power, PowerOff, Trash2, Webhook, Workflow as WorkflowIcon, Zap} from 'lucide-react';
import {NextSeo} from 'next-seo';
import {useRouter} from 'next/router';
import {useState} from 'react';
import {toast} from 'sonner';

import {DashboardLayout} from '../../components/DashboardLayout';
import {BulkDeleteDialog, DeleteDialog} from '../../components/DeleteDialogs';
import {PageHeader} from '../../components/PageHeader';
import {
  BulkActionBar,
  EditedAt,
  FilterPill,
  ListCard,
  ListCardTitle,
  type ListColumn,
  ListNameCell,
  ListResults,
  ListToolbar,
  RowMenu,
  RowMenuItem,
  usePagedList,
} from '../../components/data-table';
import {WorkflowFormDialog, type WorkflowFormValues} from '../../components/workflows/WorkflowFormDialog';
import {formatCount} from '../../lib/format';
import {errorText, network} from '../../lib/network';

type WorkflowRow = Workflow & {_count?: {steps: number; executions: number}};

// The API resolves these to the `enabled` boolean.
const STATUS_OPTIONS = [
  {value: 'active', label: 'Active'},
  {value: 'disabled', label: 'Disabled'},
];

/**
 * What starts the workflow, for every trigger type. Event triggers name the event; the others
 * are rare, but an empty "—" for them would read as a broken workflow.
 */
function Trigger({workflow}: {workflow: WorkflowRow}) {
  const config = workflow.triggerConfig && typeof workflow.triggerConfig === 'object' ? workflow.triggerConfig : {};
  let Icon = Zap;
  let label: string;
  let code: string | null = null;
  if (workflow.triggerType === 'SCHEDULE') {
    Icon = Clock;
    label = 'On schedule';
    code = 'schedule' in config ? String(config.schedule) : null;
  } else if (workflow.triggerType === 'MANUAL') {
    Icon = Webhook;
    label = 'Started via API';
  } else {
    label = 'On';
    code = 'eventName' in config ? String(config.eventName) : null;
    if (!code) label = 'No trigger event set';
  }
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-xs text-neutral-500">
      <Icon className="h-3 w-3 shrink-0" />
      <span className="shrink-0">{label}</span>
      {code && <code className="truncate font-mono bg-neutral-100 px-1.5 py-0.5 rounded text-neutral-700">{code}</code>}
    </span>
  );
}

function StatusBadge({enabled}: {enabled: boolean}) {
  return (
    <Badge variant={enabled ? 'success' : 'neutral'} className="shrink-0">
      {enabled ? 'Active' : 'Disabled'}
    </Badge>
  );
}

function Count({value}: {value: number}) {
  return <span className="text-sm font-semibold tabular-nums text-neutral-900">{formatCount(value)}</span>;
}

// Only the columns the API can sort by have an accessor.
const COLUMNS: ListColumn<WorkflowRow>[] = [
  {
    id: 'name',
    accessorKey: 'name',
    header: 'Name',
    enableHiding: false,
    meta: {cellClassName: 'max-w-[18rem]'},
    cell: ({row: {original: workflow}}) => (
      <ListNameCell href={`/workflows/${workflow.id}`} name={workflow.name} detail={workflow.description} />
    ),
  },
  {
    id: 'trigger',
    header: 'Trigger',
    meta: {cellClassName: 'max-w-[16rem]'},
    cell: ({row}) => <Trigger workflow={row.original} />,
  },
  {
    id: 'status',
    header: 'Status',
    cell: ({row}) => <StatusBadge enabled={row.original.enabled} />,
  },
  {
    id: 'steps',
    accessorFn: workflow => workflow._count?.steps ?? 0,
    header: 'Steps',
    sortDescFirst: true,
    meta: {align: 'right'},
    cell: ({row}) => <Count value={row.original._count?.steps ?? 0} />,
  },
  {
    id: 'executions',
    header: 'Executions',
    meta: {align: 'right'},
    cell: ({row}) => <Count value={row.original._count?.executions ?? 0} />,
  },
  {
    id: 'updatedAt',
    accessorKey: 'updatedAt',
    header: 'Edited',
    sortDescFirst: true,
    cell: ({row}) => <EditedAt date={row.original.updatedAt} className="text-sm text-neutral-500" />,
  },
];

export default function WorkflowsPage() {
  const router = useRouter();
  const [status, setStatus] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<Workflow | null>(null);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  // Enable/disable lives in the menu rather than as an inline toggle: switching on a workflow
  // that sends email deserves a deliberate click.
  const rowActions = (workflow: WorkflowRow) => (
    <RowMenu label={workflow.name}>
      <RowMenuItem
        icon={workflow.enabled ? PowerOff : Power}
        onSelect={() => void setEnabled(workflow.id, !workflow.enabled)}
      >
        {workflow.enabled ? 'Disable' : 'Enable'}
      </RowMenuItem>
      <RowMenuItem icon={Copy} onSelect={() => void duplicate(workflow.id)}>
        Duplicate
      </RowMenuItem>
      <DropdownMenuSeparator />
      <RowMenuItem icon={Trash2} destructive onSelect={() => setDeleting(workflow)}>
        Delete
      </RowMenuItem>
    </RowMenu>
  );

  const list = usePagedList<WorkflowRow>({
    name: 'workflows',
    endpoint: '/workflows',
    params: {status},
    columns: COLUMNS,
    rowLabel: workflow => workflow.name,
    rowActions,
  });

  async function duplicate(workflowId: string) {
    try {
      await network.fetch('POST', `/workflows/${workflowId}/duplicate`);
      toast.success('Workflow duplicated');
      list.refresh();
    } catch (error) {
      toast.error(errorText(error, 'Couldn’t duplicate the workflow. Try again.'));
    }
  }

  async function setEnabled(workflowId: string, enabled: boolean) {
    try {
      await network.fetch<Workflow, typeof WorkflowSchemas.update>('PATCH', `/workflows/${workflowId}`, {enabled});
      toast.success(`Workflow ${enabled ? 'enabled' : 'disabled'}`);
      list.refresh();
    } catch (error) {
      toast.error(errorText(error, 'Couldn’t change the workflow. Try again.'));
    }
  }

  async function create(values: WorkflowFormValues) {
    try {
      const workflow = await network.fetch<Workflow, typeof WorkflowSchemas.create>('POST', '/workflows', {
        ...values,
        enabled: false,
      });
      toast.success('Workflow created');
      void router.push(`/workflows/${workflow.id}`);
    } catch (error) {
      toast.error(errorText(error, 'Couldn’t create the workflow. Try again.'));
    }
  }

  const isFiltered = list.search.value !== '' || status !== null;
  const clearFilters = () => {
    list.search.clear();
    setStatus(null);
  };

  return (
    <>
      <NextSeo title="Workflows" />
      <DashboardLayout>
        <div className="space-y-6">
          <PageHeader
            title="Workflows"
            description={
              <>
                Automated emails triggered by contact events.{' '}
                {list.data?.total ? `${formatCount(list.data.total)} total` : ''}
              </>
            }
          >
            <Button onClick={() => setCreating(true)} className="w-full sm:w-auto">
              <Plus />
              Create workflow
            </Button>
          </PageHeader>

          <ListToolbar list={list} search={list.search} placeholder="Search workflows…">
            <FilterPill
              title="Status"
              multiple={false}
              options={STATUS_OPTIONS}
              selected={status ? [status] : []}
              onChange={([next]) => setStatus(next ?? null)}
            />
          </ListToolbar>

          {list.view === 'table' && (
            <BulkActionBar selectedCount={list.selectedIds.length} itemNoun="workflow" onClear={list.clearSelection}>
              <Button type="button" variant="destructive" size="sm" onClick={() => setBulkDeleting(true)}>
                <Trash2 />
                Delete selected
              </Button>
            </BulkActionBar>
          )}

          <ListResults
            list={list}
            icon={WorkflowIcon}
            itemNoun="workflows"
            onClearFilters={isFiltered ? clearFilters : undefined}
            empty={
              <EmptyState
                icon={WorkflowIcon}
                title="No workflows yet"
                description="Automate emails triggered by contact events."
                action={
                  <Button onClick={() => setCreating(true)}>
                    <Plus />
                    Create workflow
                  </Button>
                }
              />
            }
            renderCard={workflow => (
              <ListCard
                key={workflow.id}
                href={`/workflows/${workflow.id}`}
                label={`Open ${workflow.name}`}
                footer={<EditedAt date={workflow.updatedAt} />}
                actions={rowActions(workflow)}
              >
                <ListCardTitle
                  title={workflow.name}
                  badge={<StatusBadge enabled={workflow.enabled} />}
                  detail={workflow.description}
                />
                <div className="mt-3">
                  <Trigger workflow={workflow} />
                </div>
                <div className="mt-4 flex items-center gap-3 text-sm">
                  <span>
                    <Count value={workflow._count?.steps ?? 0} />
                    <span className="text-neutral-400 ml-1 text-xs">steps</span>
                  </span>
                  <span className="h-3 w-px bg-neutral-200" aria-hidden="true" />
                  <span>
                    <Count value={workflow._count?.executions ?? 0} />
                    <span className="text-neutral-400 ml-1 text-xs">executions</span>
                  </span>
                </div>
              </ListCard>
            )}
          />
        </div>

        <WorkflowFormDialog open={creating} onOpenChange={setCreating} onSubmit={create} />
        <DeleteDialog
          kind="workflow"
          item={deleting && {id: deleting.id, label: deleting.name}}
          onClose={() => setDeleting(null)}
          onDeleted={list.refresh}
        />
        <BulkDeleteDialog
          kind="workflow"
          ids={list.selectedIds}
          open={bulkDeleting}
          onOpenChange={setBulkDeleting}
          onDeleted={list.refresh}
        />
      </DashboardLayout>
    </>
  );
}
