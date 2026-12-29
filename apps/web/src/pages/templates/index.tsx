import type {Template} from '@plunk/db';
import {Button, cn, DropdownMenuSeparator, EmptyState} from '@plunk/ui';
import {Copy, FileText, Plus, Trash2} from 'lucide-react';
import {NextSeo} from '../../components/NextSeo';
import Link from 'next/link';
import {useState} from 'react';
import {toast} from 'sonner';

import {DashboardLayout} from '../../components/DashboardLayout';
import {BulkDeleteDialog, DeleteDialog} from '../../components/DeleteDialogs';
import {EMAIL_TYPES, EmailTypeBadge} from '../../components/EmailTypeBadge';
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
import {formatCount} from '../../lib/format';
import {errorText, network} from '../../lib/network';

/** Sender and subject, laid out the way the email shows up in an inbox. */
function InboxLine({template, className}: {template: Template; className?: string}) {
  return (
    <div className={cn('min-w-0', className)}>
      <p className="truncate text-sm text-neutral-900" title={template.subject}>
        {template.subject || <span className="italic text-neutral-400">No subject</span>}
      </p>
      <p className="truncate text-xs text-neutral-500">
        {template.fromName ? (
          <>
            <span className="text-neutral-700">{template.fromName}</span> · {template.from}
          </>
        ) : (
          template.from
        )}
      </p>
    </div>
  );
}

// Only the columns the API can sort by have an accessor.
const COLUMNS: ListColumn<Template>[] = [
  {
    id: 'name',
    accessorKey: 'name',
    header: 'Name',
    enableHiding: false,
    meta: {cellClassName: 'max-w-[16rem]'},
    cell: ({row: {original: template}}) => (
      <ListNameCell href={`/templates/${template.id}`} name={template.name} detail={template.description} />
    ),
  },
  {
    id: 'subject',
    header: 'Subject',
    meta: {label: 'Subject & sender', cellClassName: 'max-w-xs'},
    cell: ({row}) => <InboxLine template={row.original} />,
  },
  {
    id: 'type',
    header: 'Type',
    cell: ({row}) => <EmailTypeBadge type={row.original.type} />,
  },
  {
    id: 'updatedAt',
    accessorKey: 'updatedAt',
    header: 'Edited',
    sortDescFirst: true,
    cell: ({row}) => <EditedAt date={row.original.updatedAt} className="text-sm text-neutral-500" />,
  },
];

export default function TemplatesPage() {
  const [type, setType] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Template | null>(null);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const rowActions = (template: Template) => (
    <RowMenu label={template.name}>
      <RowMenuItem icon={Copy} onSelect={() => void duplicate(template.id)}>
        Duplicate
      </RowMenuItem>
      <DropdownMenuSeparator />
      <RowMenuItem icon={Trash2} destructive onSelect={() => setDeleting(template)}>
        Delete
      </RowMenuItem>
    </RowMenu>
  );

  const list = usePagedList<Template>({
    name: 'templates',
    endpoint: '/templates',
    params: {type},
    columns: COLUMNS,
    rowLabel: template => template.name,
    rowActions,
  });

  async function duplicate(templateId: string) {
    try {
      await network.fetch('POST', `/templates/${templateId}/duplicate`);
      toast.success('Template duplicated');
      list.refresh();
    } catch (error) {
      toast.error(errorText(error, 'Couldn’t duplicate the template. Try again.'));
    }
  }

  const isFiltered = list.search.value !== '' || type !== null;
  const clearFilters = () => {
    list.search.clear();
    setType(null);
  };

  return (
    <>
      <NextSeo title="Templates" />
      <DashboardLayout>
        <div className="space-y-6">
          <PageHeader
            title="Templates"
            description={
              <>
                Reusable emails for campaigns and workflows.{' '}
                {list.data?.total ? `${formatCount(list.data.total)} total` : ''}
              </>
            }
          >
            <Button asChild className="w-full sm:w-auto">
              <Link href="/templates/create">
                <Plus />
                Create template
              </Link>
            </Button>
          </PageHeader>

          <ListToolbar list={list} search={list.search} placeholder="Search templates…">
            <FilterPill
              title="Type"
              multiple={false}
              options={EMAIL_TYPES}
              selected={type ? [type] : []}
              onChange={([next]) => setType(next ?? null)}
            />
          </ListToolbar>

          {list.view === 'table' && (
            <BulkActionBar selectedCount={list.selectedIds.length} itemNoun="template" onClear={list.clearSelection}>
              <Button type="button" variant="destructive" size="sm" onClick={() => setBulkDeleting(true)}>
                <Trash2 />
                Delete selected
              </Button>
            </BulkActionBar>
          )}

          <ListResults
            list={list}
            icon={FileText}
            itemNoun="templates"
            onClearFilters={isFiltered ? clearFilters : undefined}
            empty={
              <EmptyState
                icon={FileText}
                title="No templates yet"
                description="Create reusable email designs for campaigns."
                action={
                  <Button asChild>
                    <Link href="/templates/create">
                      <Plus />
                      Create template
                    </Link>
                  </Button>
                }
              />
            }
            renderCard={template => (
              <ListCard
                key={template.id}
                href={`/templates/${template.id}`}
                label={`Edit ${template.name}`}
                footer={<EditedAt date={template.updatedAt} />}
                actions={rowActions(template)}
              >
                <ListCardTitle
                  title={template.name}
                  badge={<EmailTypeBadge type={template.type} />}
                  detail={template.description}
                />
                <InboxLine template={template} className="mt-4" />
              </ListCard>
            )}
          />
        </div>

        <DeleteDialog
          kind="template"
          item={deleting && {id: deleting.id, label: deleting.name}}
          onClose={() => setDeleting(null)}
          onDeleted={list.refresh}
        />
        <BulkDeleteDialog
          kind="template"
          ids={list.selectedIds}
          open={bulkDeleting}
          onOpenChange={setBulkDeleting}
          onDeleted={list.refresh}
        />
      </DashboardLayout>
    </>
  );
}
