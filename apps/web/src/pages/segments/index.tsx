import type {Segment} from '@plunk/db';
import {Badge, Button, cn, EmptyState} from '@plunk/ui';
import type {SortingState} from '@tanstack/react-table';
import {Filter, Plus, RefreshCw, Trash2} from 'lucide-react';
import {NextSeo} from 'next-seo';
import Link from 'next/link';
import {useMemo, useState} from 'react';

import {DashboardLayout} from '../../components/DashboardLayout';
import {DateTooltip} from '../../components/DateTooltip';
import {DeleteDialog} from '../../components/DeleteDialogs';
import {PageHeader} from '../../components/PageHeader';
import {SegmentRuleSummary, segmentRuleText} from '../../components/SegmentRuleSummary';
import {
  FilterPill,
  ListCard,
  type ListColumn,
  ListNameCell,
  ListResults,
  ListToolbar,
  useListSearch,
  useListTable,
} from '../../components/data-table';
import {formatCount, formatRelativeTime} from '../../lib/format';
import {useSegments} from '../../lib/hooks/useSegments';

const TYPE_OPTIONS = [
  {value: 'DYNAMIC', label: 'Dynamic'},
  {value: 'STATIC', label: 'Static'},
];

// The count job rewrites every segment's memberCount on a schedule, which bumps `updatedAt`.
// So `updatedAt` is effectively "last recalculated" and is labelled that way.
function RefreshedAt({date, className}: {date: Date | string; className?: string}) {
  return (
    <DateTooltip
      date={date}
      note="Member count recalculated"
      className={cn('inline-flex items-center gap-1.5', className)}
    >
      <RefreshCw className="h-3 w-3 shrink-0" />
      Refreshed {formatRelativeTime(date)}
    </DateTooltip>
  );
}

/** Resolves "member of segment" filters to names. The list holds every segment in the project. */
function useSegmentNames() {
  const {data: segments} = useSegments();
  return useMemo(() => new Map((segments ?? []).map(s => [s.id, s.name])), [segments]);
}

function Rules({segment, maxRules}: {segment: Segment; maxRules?: number}) {
  const segmentNames = useSegmentNames();
  if (segment.type === 'STATIC') return <p className="text-xs text-neutral-500">Contacts added by hand</p>;
  return <SegmentRuleSummary condition={segment.condition} segmentNames={segmentNames} maxRules={maxRules} />;
}

const COLUMNS: ListColumn<Segment>[] = [
  {
    id: 'name',
    accessorKey: 'name',
    header: 'Name',
    enableHiding: false,
    meta: {cellClassName: 'max-w-[16rem]'},
    cell: ({row: {original: segment}}) => (
      <ListNameCell href={`/segments/${segment.id}`} name={segment.name} detail={segment.description} />
    ),
  },
  {
    id: 'rules',
    header: 'Rules',
    cell: ({row}) => <Rules segment={row.original} maxRules={2} />,
  },
  {
    id: 'type',
    header: 'Type',
    cell: ({row}) => (
      <Badge variant={row.original.type === 'STATIC' ? 'neutral' : 'default'} className="shrink-0">
        {row.original.type === 'STATIC' ? 'Static' : 'Dynamic'}
      </Badge>
    ),
  },
  {
    id: 'memberCount',
    accessorKey: 'memberCount',
    header: 'Members',
    sortDescFirst: true,
    meta: {align: 'right'},
    cell: ({row}) => (
      <span className="text-sm font-semibold tabular-nums text-neutral-900">
        {formatCount(row.original.memberCount)}
      </span>
    ),
  },
  {
    id: 'updatedAt',
    accessorKey: 'updatedAt',
    header: 'Refreshed',
    sortDescFirst: true,
    cell: ({row}) => <RefreshedAt date={row.original.updatedAt} className="text-sm text-neutral-500" />,
  },
];

export default function SegmentsPage() {
  const {data: segments, mutate, isLoading} = useSegments();
  const segmentNames = useSegmentNames();
  const search = useListSearch();
  const [type, setType] = useState<string | null>(null);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [deleting, setDeleting] = useState<Segment | null>(null);

  // Every segment is already loaded, so this doesn't wait for the pause in typing.
  const query = search.input.trim().toLowerCase();
  const rows = useMemo(
    () =>
      (segments ?? []).filter(s => {
        if (type && s.type !== type) return false;
        // Rules are searchable too, so "plan" finds every segment that filters on plan.
        return [s.name, s.description ?? '', segmentRuleText(s.condition, segmentNames)].some(text =>
          text.toLowerCase().includes(query),
        );
      }),
    [segments, query, type, segmentNames],
  );

  const rowActions = (segment: Segment) => (
    <Button
      variant="ghost"
      size="sm"
      title="Delete segment"
      aria-label={`Delete ${segment.name}`}
      onClick={() => setDeleting(segment)}
    >
      <Trash2 />
    </Button>
  );

  const list = useListTable<Segment>({
    name: 'segments',
    columns: COLUMNS,
    rowLabel: segment => segment.name,
    rowActions,
    rows,
    sorting,
    onSortingChange: setSorting,
    sortRows: true,
  });

  const isFiltered = query !== '' || type !== null;
  const clearFilters = () => {
    search.clear();
    setType(null);
  };

  const createButton = (
    <Button asChild className="w-full sm:w-auto">
      <Link href="/segments/new">
        <Plus />
        Create segment
      </Link>
    </Button>
  );

  return (
    <>
      <NextSeo title="Segments" />
      <DashboardLayout>
        <div className="space-y-6">
          <PageHeader
            title="Segments"
            description={
              <>
                Groups of contacts, defined by filters or picked by hand.{' '}
                {segments?.length ? `${formatCount(segments.length)} total` : ''}
              </>
            }
          >
            {createButton}
          </PageHeader>

          <ListToolbar list={list} search={search} placeholder="Search by name or rule…">
            <FilterPill
              title="Type"
              multiple={false}
              options={TYPE_OPTIONS}
              selected={type ? [type] : []}
              onChange={([next]) => setType(next ?? null)}
            />
          </ListToolbar>

          <ListResults
            list={{...list, isLoading}}
            icon={Filter}
            itemNoun="segments"
            onClearFilters={isFiltered ? clearFilters : undefined}
            empty={
              <EmptyState
                icon={Filter}
                title="No segments yet"
                description="Group contacts by attributes to target specific audiences."
                action={createButton}
              />
            }
            renderCard={segment => (
              <ListCard
                key={segment.id}
                href={`/segments/${segment.id}`}
                label={`Open ${segment.name}`}
                footer={<RefreshedAt date={segment.updatedAt} />}
                actions={rowActions(segment)}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-neutral-900 leading-snug truncate">{segment.name}</h3>
                      {segment.type === 'STATIC' && (
                        <Badge variant="neutral" className="shrink-0">
                          Static
                        </Badge>
                      )}
                    </div>
                    {segment.description && (
                      <p className="mt-0.5 text-sm text-neutral-500 truncate">{segment.description}</p>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-lg font-semibold leading-tight tabular-nums text-neutral-900">
                      {formatCount(segment.memberCount)}
                    </p>
                    <p className="text-xs text-neutral-400">members</p>
                  </div>
                </div>
                <div className="mt-4">
                  <Rules segment={segment} />
                </div>
              </ListCard>
            )}
          />
        </div>

        <DeleteDialog
          kind="segment"
          item={deleting && {id: deleting.id, label: deleting.name}}
          onClose={() => setDeleting(null)}
          onDeleted={() => void mutate()}
        />
      </DashboardLayout>
    </>
  );
}
