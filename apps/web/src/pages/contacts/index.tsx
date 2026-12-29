import type {Contact} from '@plunk/db';
import type {BulkContactActionSelector, ContactSubscriptionStatus, CursorPaginatedResponse} from '@plunk/types';
import {Button, Card, Checkbox, EmptyState} from '@plunk/ui';
import type {RowSelectionState, SortingState} from '@tanstack/react-table';
import {Edit, MailCheck, MailX, Plus, Trash2, Upload, Users} from 'lucide-react';
import {NextSeo} from '../../components/NextSeo';
import Link from 'next/link';
import {useState} from 'react';
import useSWR from 'swr';

import {DashboardLayout} from '../../components/DashboardLayout';
import {DateTooltip} from '../../components/DateTooltip';
import {DeleteDialog} from '../../components/DeleteDialogs';
import {PageHeader} from '../../components/PageHeader';
import {BulkActionsDialog, type BulkOperation} from '../../components/contacts/BulkActionsDialog';
import {CreateContactDialog} from '../../components/contacts/CreateContactDialog';
import {ImportContactsDialog} from '../../components/contacts/ImportContactsDialog';
import {
  BulkActionBar,
  FilterPill,
  type ListColumn,
  ListResults,
  ListToolbar,
  listUrl,
  useListSearch,
  useListTable,
} from '../../components/data-table';
import {ContactStatusBadge, ContactStatusIcon} from '../../lib/contactStatus';
import {formatCount, formatRelativeTime} from '../../lib/format';
import {useScopedState} from '../../lib/hooks/useScopedState';

const PAGE_SIZE = 50;

const STATUS_OPTIONS: {value: ContactSubscriptionStatus; label: string}[] = [
  {value: 'subscribed', label: 'Subscribed'},
  // Snoozed contacts are `subscribed = false` and would otherwise hide inside Unsubscribed,
  // where they read as churn rather than as people who are coming back.
  {value: 'snoozed', label: 'Snoozed'},
  {value: 'unsubscribed', label: 'Unsubscribed'},
];

// Only the columns the API can sort by have an accessor.
const COLUMNS: ListColumn<Contact>[] = [
  {
    id: 'email',
    accessorKey: 'email',
    header: 'Email',
    enableHiding: false,
    cell: ({row: {original: contact}}) => (
      <div className="flex items-center gap-2">
        <ContactStatusIcon contact={contact} />
        <Link
          href={`/contacts/${contact.id}`}
          className="text-sm font-medium text-neutral-900 hover:text-neutral-700 focus-visible:outline-none focus-visible:underline"
        >
          {contact.email}
        </Link>
      </div>
    ),
  },
  {
    id: 'status',
    header: 'Status',
    cell: ({row}) => <ContactStatusBadge contact={row.original} />,
  },
  {
    id: 'createdAt',
    accessorKey: 'createdAt',
    header: 'Created',
    sortDescFirst: true,
    cell: ({row}) => <DateTooltip date={row.original.createdAt} className="text-sm text-neutral-500" />,
  },
  {
    id: 'updatedAt',
    header: 'Updated',
    cell: ({row}) => (
      <span className="text-sm text-neutral-500 whitespace-nowrap">{formatRelativeTime(row.original.updatedAt)}</span>
    ),
  },
];

const DEFAULT_VISIBILITY = {updatedAt: false};

const FIRST_PAGE: string[] = [];
const NONE: RowSelectionState = {};

export default function ContactsPage() {
  const search = useListSearch();
  const [status, setStatus] = useState<ContactSubscriptionStatus | null>(null);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [deleting, setDeleting] = useState<Contact | null>(null);
  const [operation, setOperation] = useState<BulkOperation>('subscribe');
  const [bulkOpen, setBulkOpen] = useState(false);

  const sort = sorting[0];
  const filter = {search: search.value, status};
  const firstPage = listUrl('/contacts', {
    ...filter,
    sort: sort?.id,
    dir: sort && (sort.desc ? 'desc' : 'asc'),
    limit: PAGE_SIZE,
  });

  // The cursor of every page after the first, up to the one on screen. Cursors only mean something
  // within one search, filter and order.
  const [cursors, setCursors] = useScopedState(firstPage, FIRST_PAGE);
  const cursor = cursors.at(-1);
  const key = cursor ? `${firstPage}&cursor=${encodeURIComponent(cursor)}` : firstPage;

  const {data, mutate, isLoading} = useSWR<CursorPaginatedResponse<Contact>>(key, {
    revalidateOnFocus: false,
    keepPreviousData: true,
  });
  // Only the first page carries the total.
  const {data: first, mutate: mutateFirst} = useSWR<CursorPaginatedResponse<Contact>>(firstPage, {
    revalidateOnFocus: false,
    revalidateIfStale: false,
  });
  const total = first?.total ?? 0;
  const contacts = data?.data ?? [];

  // Deleting every contact on the last page leaves it empty; go back one.
  if (data && !isLoading && contacts.length === 0 && cursors.length > 0) setCursors(cursors.slice(0, -1));

  const refresh = () => {
    void mutate();
    if (cursor) void mutateFirst();
  };

  // A selection is either the rows ticked on this page, or everything that matches the search and
  // filter except the rows unticked on any page.
  const [allMatching, setAllMatching] = useScopedState(listUrl('', filter), false);
  const [ticked, setTicked] = useScopedState(allMatching ? `all:${listUrl('', filter)}` : key, NONE);
  const excludedIds = allMatching ? Object.keys(ticked) : [];
  const rowSelection = allMatching
    ? Object.fromEntries(contacts.filter(({id}) => !ticked[id]).map(({id}) => [id, true as const]))
    : ticked;

  const rowActions = (contact: Contact) => (
    <div className="flex items-center gap-1">
      <Button asChild variant="ghost" size="sm" title="Edit contact">
        <Link href={`/contacts/${contact.id}`} aria-label={`Edit ${contact.email}`}>
          <Edit />
        </Link>
      </Button>
      <Button
        variant="ghost"
        size="sm"
        title="Delete contact"
        aria-label={`Delete ${contact.email}`}
        onClick={() => setDeleting(contact)}
      >
        <Trash2 />
      </Button>
    </div>
  );

  const list = useListTable<Contact>({
    name: 'contacts',
    columns: COLUMNS,
    defaultView: 'table',
    defaultVisibility: DEFAULT_VISIBILITY,
    rowLabel: contact => contact.email,
    rowActions,
    rows: contacts,
    sorting,
    onSortingChange: setSorting,
    rowSelection,
    onRowSelectionChange: updater => {
      const selected = updater instanceof Function ? updater(rowSelection) : updater;
      if (!allMatching) return setTicked(selected);
      const onPage = new Set(contacts.map(({id}) => id));
      const unticked = [
        ...Object.keys(ticked).filter(id => !onPage.has(id)),
        ...contacts.filter(({id}) => !selected[id]).map(({id}) => id),
      ];
      setTicked(Object.fromEntries(unticked.map(id => [id, true as const])));
    },
  });

  const selectedIds = list.table.getSelectedRowModel().rows.map(row => row.id);
  const selectedCount = allMatching ? Math.max(0, total - excludedIds.length) : selectedIds.length;
  const selector: BulkContactActionSelector = allMatching
    ? {
        mode: 'query',
        filter: {...(search.value && {search: search.value}), ...(status && {status})},
        excludeIds: excludedIds,
      }
    : {mode: 'ids', contactIds: selectedIds};

  const clearSelection = () => {
    setTicked(NONE);
    setAllMatching(false);
  };

  const openBulk = (next: BulkOperation) => {
    setOperation(next);
    setBulkOpen(true);
  };

  const isFiltered = search.value !== '' || status !== null;
  const clearFilters = () => {
    search.clear();
    setStatus(null);
  };

  const shownBefore = cursors.length * PAGE_SIZE;

  return (
    <>
      <NextSeo title="Contacts" />
      <DashboardLayout>
        <div className="space-y-6">
          <PageHeader
            title="Contacts"
            description={
              <>
                Everyone you can send to.{' '}
                {total > 0 ? `${formatCount(total)} ${isFiltered ? 'matching' : 'total'}` : ''}
              </>
            }
          >
            <Button variant="outline" onClick={() => setImporting(true)} className="flex-1 sm:flex-none">
              <Upload />
              <span className="hidden sm:inline">Import CSV</span>
              <span className="sm:hidden">Import</span>
            </Button>
            <Button onClick={() => setCreating(true)} className="flex-1 sm:flex-none">
              <Plus />
              <span className="hidden sm:inline">Add contact</span>
              <span className="sm:hidden">Add</span>
            </Button>
          </PageHeader>

          <ListToolbar list={list} search={search} placeholder="Search by email…">
            <FilterPill
              title="Status"
              multiple={false}
              options={STATUS_OPTIONS}
              selected={status ? [status] : []}
              onChange={([next]) => setStatus((next as ContactSubscriptionStatus | undefined) ?? null)}
            />
          </ListToolbar>

          <BulkActionBar
            selectedCount={selectedCount}
            itemNoun="contact"
            onClear={clearSelection}
            note={
              allMatching ? (
                <span className="text-sm text-neutral-500 whitespace-nowrap">All matching selected</span>
              ) : (
                list.table.getIsAllPageRowsSelected() &&
                total > contacts.length && (
                  <button
                    type="button"
                    onClick={() => setAllMatching(true)}
                    className="text-sm font-medium text-neutral-600 underline-offset-4 transition-colors hover:text-neutral-900 hover:underline focus-visible:outline-none focus-visible:underline focus-visible:text-neutral-900 whitespace-nowrap rounded-sm tabular-nums"
                  >
                    Select all {formatCount(total)}
                    {isFiltered ? ' matching' : ''}
                  </button>
                )
              )
            }
          >
            <Button variant="outline" size="sm" onClick={() => openBulk('subscribe')}>
              <MailCheck />
              Subscribe
            </Button>
            <Button variant="outline" size="sm" onClick={() => openBulk('unsubscribe')}>
              <MailX />
              Unsubscribe
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => openBulk('delete')}
              className="text-neutral-700 transition-colors hover:bg-red-50 hover:text-red-700 hover:border-red-200"
            >
              <Trash2 />
              Delete
            </Button>
          </BulkActionBar>

          <ListResults
            list={{
              ...list,
              isLoading: !data && isLoading,
              pagination: {
                summary: `Showing ${formatCount(shownBefore + 1)} to ${formatCount(shownBefore + contacts.length)}${
                  total > 0 ? ` of ${formatCount(total)}` : ''
                }`,
                onPrevious: cursors.length > 0 ? () => setCursors(cursors.slice(0, -1)) : undefined,
                onNext: data?.hasMore && data.cursor ? () => setCursors([...cursors, data.cursor!]) : undefined,
                // The next cursor belongs to the rows on screen, so wait for the new ones.
                isLoading,
              },
            }}
            icon={Users}
            itemNoun="contacts"
            onClearFilters={isFiltered ? clearFilters : undefined}
            empty={
              <EmptyState
                icon={Users}
                title="No contacts yet"
                description="Add contacts to start tracking engagement."
                action={
                  <Button onClick={() => setCreating(true)}>
                    <Plus />
                    Add contact
                  </Button>
                }
              />
            }
            renderCard={contact => (
              <Card
                key={contact.id}
                data-state={rowSelection[contact.id] ? 'selected' : undefined}
                className="flex flex-col transition-colors hover:border-neutral-300 data-[state=selected]:border-neutral-400 data-[state=selected]:bg-hover/60"
              >
                <div className="flex items-start gap-3 p-4">
                  <Checkbox
                    className="mt-0.5 shrink-0"
                    checked={rowSelection[contact.id] ?? false}
                    onCheckedChange={value => list.table.getRow(contact.id).toggleSelected(!!value)}
                    aria-label={`Select ${contact.email}`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <Link
                        href={`/contacts/${contact.id}`}
                        className="flex min-w-0 items-center gap-2 text-sm font-medium text-neutral-900 hover:text-neutral-700 focus-visible:outline-none focus-visible:underline"
                      >
                        <ContactStatusIcon contact={contact} />
                        <span className="truncate">{contact.email}</span>
                      </Link>
                      <div className="shrink-0">
                        <ContactStatusBadge contact={contact} />
                      </div>
                    </div>
                    <div className="mt-3 flex items-center justify-between">
                      <DateTooltip date={contact.createdAt} className="text-xs text-neutral-400">
                        Added {formatRelativeTime(contact.createdAt)}
                      </DateTooltip>
                      {rowActions(contact)}
                    </div>
                  </div>
                </div>
              </Card>
            )}
          />
        </div>

        <CreateContactDialog open={creating} onOpenChange={setCreating} onSuccess={refresh} />
        <ImportContactsDialog open={importing} onOpenChange={setImporting} onSuccess={refresh} />
        <BulkActionsDialog
          open={bulkOpen}
          onOpenChange={setBulkOpen}
          operation={operation}
          selector={selector}
          targetCount={selectedCount}
          onSuccess={() => {
            refresh();
            clearSelection();
          }}
        />
        <DeleteDialog
          kind="contact"
          item={deleting && {id: deleting.id, label: deleting.email}}
          onClose={() => setDeleting(null)}
          onDeleted={refresh}
        />
      </DashboardLayout>
    </>
  );
}
