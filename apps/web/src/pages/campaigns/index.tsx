import {ARCHIVABLE_CAMPAIGN_STATUSES, type CampaignSchemas, engagementRate} from '@plunk/shared';
import type {CampaignListItem, CampaignListResponse} from '@plunk/types';
import {Button, DropdownMenuSeparator, EmptyState} from '@plunk/ui';
import dayjs from 'dayjs';
import {Archive, ArchiveRestore, CircleStop, Copy, Megaphone, Trash2} from 'lucide-react';
import {NextSeo} from '../../components/NextSeo';
import {useState} from 'react';
import {toast} from 'sonner';

import {DashboardLayout} from '../../components/DashboardLayout';
import {DateTooltip} from '../../components/DateTooltip';
import {BulkDeleteDialog, DeleteDialog} from '../../components/DeleteDialogs';
import {PageHeader} from '../../components/PageHeader';
import {CampaignAudience} from '../../components/campaigns/CampaignAudience';
import {CAMPAIGN_STATUS_OPTIONS, CampaignStatusBadge} from '../../components/campaigns/CampaignStatusBadge';
import {CancelCampaignDialog} from '../../components/campaigns/CancelCampaignDialog';
import {CreateCampaignMenu} from '../../components/campaigns/CreateCampaignMenu';
import {StartFromDialog} from '../../components/campaigns/StartFromDialog';
import {
  BulkActionBar,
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
import type {CampaignSourceKind} from '../../lib/campaignSource';
import {formatCount, formatPercent, formatRelativeTime, pluralize} from '../../lib/format';
import {errorText, network} from '../../lib/network';

const rate = (count: number, of: number) => (of > 0 ? (count / of) * 100 : 0);
const engagement = (count: number, {sentCount, untrackedCount}: CampaignListItem) =>
  engagementRate(count, {sent: sentCount, untracked: untrackedCount});

const NO_SUBJECT = <span className="italic text-neutral-400">No subject</span>;

/**
 * The one date that matters for the campaign's state: when it went out, when it will, or when
 * the draft was last touched. `updatedAt` alone says little once a campaign has been sent.
 */
function CampaignTiming({campaign, className}: {campaign: CampaignListItem; className?: string}) {
  let label: string;
  let date: Date | string;
  switch (campaign.status) {
    case 'SCHEDULED':
      date = campaign.scheduledFor ?? campaign.updatedAt;
      label = `Sends ${dayjs(date).format(dayjs(date).isSame(dayjs(), 'year') ? 'MMM D, HH:mm' : 'MMM D YYYY, HH:mm')}`;
      break;
    case 'SENDING':
      date = campaign.sentAt ?? campaign.updatedAt;
      label = 'Sending now';
      break;
    case 'SENT':
      date = campaign.sentAt ?? campaign.updatedAt;
      label = `Sent ${formatRelativeTime(date)}`;
      break;
    case 'CANCELLED':
      date = campaign.updatedAt;
      label = `Cancelled ${formatRelativeTime(date)}`;
      break;
    default:
      date = campaign.updatedAt;
      label = `Edited ${formatRelativeTime(date)}`;
  }
  return (
    <DateTooltip date={date} className={className}>
      {label}
    </DateTooltip>
  );
}

/**
 * The card's figures, per state. Sent campaigns get the full funnel; anything not yet sent shows
 * how many it will reach, and a campaign going out shows its progress.
 */
function CampaignCardStats({campaign}: {campaign: CampaignListItem}) {
  const stat = (value: string, label: string) => (
    <span>
      <strong className="font-semibold text-neutral-900 tabular-nums">{value}</strong>
      <span className="text-neutral-400 ml-1 text-xs">{label}</span>
    </span>
  );
  const divider = <span className="h-3 w-px bg-neutral-200" aria-hidden="true" />;

  if (campaign.status === 'SENDING') {
    const pct = rate(campaign.sentCount, campaign.totalRecipients);
    return (
      <div className="mt-4 text-sm">
        <div className="flex items-baseline justify-between">
          {stat(formatPercent(pct, 0), 'sent')}
          <span className="text-xs text-neutral-400 tabular-nums">
            {formatCount(campaign.sentCount)} of {formatCount(campaign.totalRecipients)}
          </span>
        </div>
        <div className="mt-1.5 h-1 rounded-full bg-neutral-100">
          <div className="h-1 rounded-full bg-neutral-900 transition-[width]" style={{width: `${pct}%`}} />
        </div>
      </div>
    );
  }

  if (campaign.status === 'SENT' || (campaign.status === 'CANCELLED' && campaign.sentCount > 0)) {
    const openRate = engagement(campaign.openedCount, campaign);
    const clickRate = engagement(campaign.clickedCount, campaign);
    return (
      <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
        {stat(formatCount(campaign.sentCount), 'sent')}
        {divider}
        {openRate === null || clickRate === null ? (
          <span className="text-xs text-neutral-500">Opens and clicks not tracked</span>
        ) : (
          <>
            {stat(formatPercent(openRate), 'opened')}
            {divider}
            {stat(formatPercent(clickRate), 'clicked')}
          </>
        )}
      </div>
    );
  }

  if (campaign.totalRecipients === 0) return null;
  return (
    <div className="mt-4 text-sm">
      {stat(
        formatCount(campaign.totalRecipients),
        campaign.status === 'CANCELLED' ? 'recipients' : 'estimated recipients',
      )}
    </div>
  );
}

/** Rate over sent, with the raw count under it. Nothing to show until something has been sent. */
function MetricCell({
  value,
  of,
  percent = rate(value, of),
  decimals = 1,
}: {
  value: number;
  of: number;
  /** Set where the rate isn't simply over sent; null when it couldn't be measured */
  percent?: number | null;
  decimals?: number;
}) {
  if (of === 0) return <span className="text-sm text-neutral-300">—</span>;
  if (percent === null) return <span className="text-xs text-neutral-500">Not tracked</span>;
  return (
    <div className="text-sm tabular-nums">
      <span className="font-semibold text-neutral-900">{formatPercent(percent, decimals)}</span>
      <span className="block text-xs text-neutral-400">{formatCount(value)}</span>
    </div>
  );
}

/** Opens or clicks, which only tracked emails can have */
function EngagementCell({count, campaign}: {count: number; campaign: CampaignListItem}) {
  return <MetricCell value={count} of={campaign.sentCount} percent={engagement(count, campaign)} />;
}

/** Recipient figure per state: who it reached once sent, who it will reach before that. */
function Recipients({campaign}: {campaign: CampaignListItem}) {
  if (campaign.status === 'SENDING') {
    const pct = rate(campaign.sentCount, campaign.totalRecipients);
    return (
      <div className="ml-auto w-24 text-sm tabular-nums">
        <span className="font-semibold text-neutral-900">{formatPercent(pct, 0)}</span>
        <span className="text-xs text-neutral-400"> sent</span>
        <div className="mt-1 h-1 rounded-full bg-neutral-100">
          <div className="h-1 rounded-full bg-neutral-900" style={{width: `${pct}%`}} />
        </div>
      </div>
    );
  }
  const count = campaign.status === 'SENT' ? campaign.sentCount : campaign.totalRecipients;
  if (count === 0) return <span className="text-sm text-neutral-300">—</span>;
  return (
    <span
      className={
        'text-sm tabular-nums ' + (campaign.status === 'SENT' ? 'font-semibold text-neutral-900' : 'text-neutral-500')
      }
      title={campaign.status === 'SENT' ? undefined : 'Estimated, counted when the campaign sends'}
    >
      {formatCount(count)}
    </span>
  );
}

// Only the columns the API can sort by have an accessor.
const COLUMNS: ListColumn<CampaignListItem>[] = [
  {
    id: 'name',
    accessorKey: 'name',
    header: 'Name',
    enableHiding: false,
    meta: {cellClassName: 'max-w-[18rem]'},
    cell: ({row: {original: campaign}}) => (
      <ListNameCell href={`/campaigns/${campaign.id}`} name={campaign.name} detail={campaign.subject || NO_SUBJECT} />
    ),
  },
  {
    id: 'status',
    header: 'Status',
    cell: ({row}) => <CampaignStatusBadge status={row.original.status} />,
  },
  {
    id: 'audience',
    header: 'Audience',
    meta: {cellClassName: 'max-w-[12rem]'},
    cell: ({row}) => <CampaignAudience campaign={row.original} className="max-w-full text-sm" />,
  },
  {
    id: 'sent',
    header: 'Recipients',
    meta: {align: 'right'},
    cell: ({row}) => <Recipients campaign={row.original} />,
  },
  {
    id: 'opened',
    header: 'Opened',
    meta: {align: 'right'},
    cell: ({row}) => <EngagementCell count={row.original.openedCount} campaign={row.original} />,
  },
  {
    id: 'clicked',
    header: 'Clicked',
    meta: {align: 'right'},
    cell: ({row}) => <EngagementCell count={row.original.clickedCount} campaign={row.original} />,
  },
  {
    id: 'bounced',
    header: 'Bounced',
    meta: {align: 'right'},
    cell: ({row}) => <MetricCell value={row.original.bouncedCount} of={row.original.sentCount} />,
  },
  {
    id: 'complained',
    header: 'Complaints',
    meta: {align: 'right'},
    // Two decimals: complaint thresholds sit around 0.1%, which one decimal would flatten.
    cell: ({row}) => <MetricCell value={row.original.complainedCount} of={row.original.sentCount} decimals={2} />,
  },
  {
    id: 'when',
    header: 'Date',
    cell: ({row}) => <CampaignTiming campaign={row.original} className="text-sm text-neutral-500" />,
  },
];

// Opt-in from the Columns menu; the detail page already breaks them down, and most scans of the
// list are about engagement.
const DEFAULT_VISIBILITY = {bounced: false, complained: false};

export default function CampaignsPage() {
  const [status, setStatus] = useState<string | null>(null);
  // Deliberately not persisted, unlike the view and column preferences: an archive scope you
  // don't remember entering looks like a project that lost its campaigns.
  const [showArchived, setShowArchived] = useState(false);
  const [startFrom, setStartFrom] = useState<CampaignSourceKind>('template');
  const [startFromOpen, setStartFromOpen] = useState(false);
  const [cancelling, setCancelling] = useState<CampaignListItem | null>(null);
  const [deleting, setDeleting] = useState<CampaignListItem | null>(null);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [bulkArchiving, setBulkArchiving] = useState(false);

  // Delete is for drafts only, cancel for campaigns that are scheduled or going out.
  const rowActions = (campaign: CampaignListItem) => {
    const canCancel = campaign.status === 'SCHEDULED' || campaign.status === 'SENDING';
    return (
      <RowMenu label={campaign.name}>
        {campaign.archived ? (
          <RowMenuItem icon={ArchiveRestore} onSelect={() => void setArchived(campaign.id, false)}>
            Restore
          </RowMenuItem>
        ) : (
          <>
            <RowMenuItem icon={Copy} onSelect={() => void duplicate(campaign.id)}>
              Duplicate
            </RowMenuItem>
            {ARCHIVABLE_CAMPAIGN_STATUSES.includes(campaign.status) && (
              <RowMenuItem icon={Archive} onSelect={() => void setArchived(campaign.id, true)}>
                Archive
              </RowMenuItem>
            )}
            {(campaign.status === 'DRAFT' || canCancel) && <DropdownMenuSeparator />}
            {campaign.status === 'DRAFT' && (
              <RowMenuItem icon={Trash2} destructive onSelect={() => setDeleting(campaign)}>
                Delete
              </RowMenuItem>
            )}
            {canCancel && (
              <RowMenuItem icon={CircleStop} destructive onSelect={() => setCancelling(campaign)}>
                {campaign.status === 'SCHEDULED' ? 'Stop' : 'Cancel sending'}
              </RowMenuItem>
            )}
          </>
        )}
      </RowMenu>
    );
  };

  const list = usePagedList<CampaignListItem, CampaignListResponse>({
    name: 'campaigns',
    endpoint: '/campaigns',
    params: {status, archived: showArchived ? 'true' : null},
    columns: COLUMNS,
    defaultVisibility: DEFAULT_VISIBILITY,
    rowLabel: campaign => campaign.name,
    rowActions,
  });

  const archivedCount = list.data?.archivedCount ?? 0;

  async function duplicate(campaignId: string) {
    try {
      await network.fetch('POST', `/campaigns/${campaignId}/duplicate`);
      toast.success('Campaign duplicated');
      list.refresh();
    } catch (error) {
      toast.error(errorText(error, 'Couldn’t duplicate the campaign. Try again.'));
    }
  }

  // No confirmation dialog on purpose: archiving destroys nothing and the undo action on the
  // toast reverses it in one click, which is a cheaper recovery than a modal on every archive.
  async function setArchived(campaignId: string, archived: boolean) {
    try {
      await network.fetch('POST', `/campaigns/${campaignId}/${archived ? 'archive' : 'unarchive'}`);
      if (archived) {
        toast.success('Campaign archived', {
          action: {label: 'Undo', onClick: () => void setArchived(campaignId, false)},
        });
      } else {
        toast.success('Campaign restored');
      }
      list.refresh();
    } catch (error) {
      toast.error(errorText(error, `Couldn’t ${archived ? 'archive' : 'restore'} the campaign. Try again.`));
    }
  }

  async function setSelectedArchived(archived: boolean) {
    setBulkArchiving(true);
    try {
      const {updated} = await network.fetch<{updated: number}, typeof CampaignSchemas.bulkUpdate>(
        'POST',
        '/campaigns/bulk-update',
        {ids: list.selectedIds, archived},
      );
      toast.success(`${pluralize(updated, 'campaign')} ${archived ? 'archived' : 'restored'}`);
      list.refresh();
    } catch (error) {
      toast.error(errorText(error, `Couldn’t ${archived ? 'archive' : 'restore'} those campaigns. Try again.`));
    } finally {
      setBulkArchiving(false);
    }
  }

  const openStartFrom = (source: CampaignSourceKind) => {
    setStartFrom(source);
    setStartFromOpen(true);
  };

  // The archive is a scope, not a filter: clearing the filters stays inside it.
  const isFiltered = list.search.value !== '' || status !== null;
  const clearFilters = () => {
    list.search.clear();
    setStatus(null);
  };

  return (
    <>
      <NextSeo title="Campaigns" />
      <DashboardLayout>
        <div className="space-y-6">
          <PageHeader
            title="Campaigns"
            description={
              <>
                One-off emails sent to a list of contacts.{' '}
                {list.data?.total ? `${formatCount(list.data.total)} total` : ''}
              </>
            }
          >
            <CreateCampaignMenu onStartFrom={openStartFrom} className="w-full sm:w-auto" />
          </PageHeader>

          <ListToolbar list={list} search={list.search} placeholder="Search campaigns…">
            <FilterPill
              title="Status"
              multiple={false}
              options={CAMPAIGN_STATUS_OPTIONS}
              selected={status ? [status] : []}
              onChange={([next]) => setStatus(next ?? null)}
            />
            {/* Hidden until the project has archived something, so a list that never uses the
                feature pays no chrome for it. */}
            {(archivedCount > 0 || showArchived) && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-pressed={showArchived}
                title={showArchived ? 'Back to active campaigns' : 'Show archived campaigns'}
                onClick={() => setShowArchived(!showArchived)}
                className={'gap-1.5 ' + (showArchived ? 'bg-neutral-100 border-neutral-300' : '')}
              >
                <Archive className="text-neutral-500" />
                Archived
                {!showArchived && <span className="text-neutral-500 tabular-nums">{formatCount(archivedCount)}</span>}
              </Button>
            )}
          </ListToolbar>

          {/* One text row rather than a banner card: the toggle above already carries the state,
              this makes it unmissable and offers the exit. */}
          {showArchived && (
            <div className="flex items-center gap-2 text-sm text-neutral-500">
              <span>Showing archived campaigns.</span>
              <button
                type="button"
                onClick={() => setShowArchived(false)}
                className="font-medium text-neutral-900 underline underline-offset-2 hover:text-neutral-600 transition-colors"
              >
                Back to active
              </button>
            </div>
          )}

          {list.view === 'table' && (
            <BulkActionBar selectedCount={list.selectedIds.length} itemNoun="campaign" onClear={list.clearSelection}>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void setSelectedArchived(!showArchived)}
                disabled={bulkArchiving}
              >
                {showArchived ? <ArchiveRestore /> : <Archive />}
                {showArchived ? 'Restore selected' : 'Archive selected'}
              </Button>
              {!showArchived && (
                <Button type="button" variant="destructive" size="sm" onClick={() => setBulkDeleting(true)}>
                  <Trash2 />
                  Delete selected
                </Button>
              )}
            </BulkActionBar>
          )}

          <ListResults
            list={list}
            icon={Megaphone}
            itemNoun="campaigns"
            onClearFilters={isFiltered ? clearFilters : undefined}
            empty={
              showArchived ? (
                <EmptyState
                  icon={Archive}
                  title="No archived campaigns"
                  description="Archiving hides a campaign from your list without deleting it. Its stats stay available."
                  action={
                    <Button variant="outline" onClick={() => setShowArchived(false)}>
                      Back to active
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={Megaphone}
                  title="No campaigns yet"
                  description="Send one-off emails to groups of contacts."
                  action={<CreateCampaignMenu onStartFrom={openStartFrom} />}
                />
              )
            }
            renderCard={campaign => (
              <ListCard
                key={campaign.id}
                href={`/campaigns/${campaign.id}`}
                label={`Open ${campaign.name}`}
                footer={
                  <div className="flex min-w-0 items-center gap-3">
                    <CampaignAudience campaign={campaign} className="text-neutral-400" />
                    <span className="h-3 w-px shrink-0 bg-neutral-200" aria-hidden="true" />
                    <CampaignTiming campaign={campaign} />
                  </div>
                }
                actions={rowActions(campaign)}
              >
                <ListCardTitle
                  title={campaign.name}
                  badge={<CampaignStatusBadge status={campaign.status} />}
                  detail={campaign.subject || NO_SUBJECT}
                />
                <CampaignCardStats campaign={campaign} />
              </ListCard>
            )}
          />
        </div>

        <CancelCampaignDialog
          campaign={cancelling}
          // As old as the last load, so only ever too low: a campaign that had sent shows the
          // permanent-cancel warning, the one this dialog must not leave out.
          sentCount={cancelling?.sentCount ?? 0}
          onClose={() => setCancelling(null)}
          onCancelled={list.refresh}
        />
        <DeleteDialog
          kind="campaign"
          item={deleting && {id: deleting.id, label: deleting.name}}
          onClose={() => setDeleting(null)}
          onDeleted={list.refresh}
        />
        <BulkDeleteDialog
          kind="campaign"
          ids={list.selectedIds}
          open={bulkDeleting}
          onOpenChange={setBulkDeleting}
          onDeleted={list.refresh}
        />
        <StartFromDialog kind={startFrom} open={startFromOpen} onOpenChange={setStartFromOpen} />
      </DashboardLayout>
    </>
  );
}
