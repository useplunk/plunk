import type {Contact} from '@plunk/db';
import {EmailStatus} from '@plunk/db';
import type {CampaignRecipient, CampaignRecipientType, CursorPaginatedResponse} from '@plunk/types';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@plunk/ui';
import {AlertCircle, ExternalLink} from 'lucide-react';
import Link from 'next/link';
import {forwardRef, useState} from 'react';
import useSWR from 'swr';

import {ContactStatusBadge} from '../../lib/contactStatus';
import {formatCount, formatFullDateTime, formatRelativeTime, pluralize} from '../../lib/format';
import {Segmented} from '../Segmented';

/** The campaign counters the filter labels quote. Only what this component reads. */
export interface CampaignRecipientCounts {
  deliveredCount: number;
  openedCount: number;
  clickedCount: number;
  bouncedCount: number;
  complainedCount: number;
  unsubscribedCount: number;
}

const FILTERS: readonly {
  value: CampaignRecipientType;
  label: string;
  count?: (c: CampaignRecipientCounts) => number;
  empty: string;
  /** What the list is ordered by, said under the filter so the order never looks random. */
  order: string;
}[] = [
  {value: 'all', label: 'All', empty: 'This campaign has no recipients.', order: 'Every recipient of this campaign.'},
  {
    value: 'delivered',
    label: 'Delivered',
    count: c => c.deliveredCount,
    empty: 'No delivery has been confirmed yet.',
    order: 'Recipients whose mail server accepted the email.',
  },
  {
    value: 'opened',
    label: 'Opened',
    count: c => c.openedCount,
    empty: 'Nobody has opened this campaign yet.',
    order: 'Most recent first. Some mail apps open email automatically, so treat opens as an estimate.',
  },
  {
    value: 'clicked',
    label: 'Clicked',
    count: c => c.clickedCount,
    empty: 'Nobody has clicked a link in this campaign yet.',
    order: 'Most recent first.',
  },
  {
    value: 'unopened',
    label: 'Not opened',
    empty: 'Everyone this campaign reached has opened or clicked it.',
    order:
      'Reached but not opened or clicked. Some mail apps block the images that register an open, so a few may have read it.',
  },
  {
    value: 'bounced',
    label: 'Bounced',
    count: c => c.bouncedCount,
    empty: 'No address bounced on this campaign.',
    order: 'Most recent first. Each one is now unsubscribed.',
  },
  {
    value: 'complained',
    label: 'Spam reports',
    count: c => c.complainedCount,
    empty: 'Nobody reported this campaign as spam.',
    order: 'Most recent first. Each one is now unsubscribed.',
  },
  {
    value: 'unsubscribed',
    label: 'Unsubscribed',
    count: c => c.unsubscribedCount,
    empty: 'Nobody unsubscribed from this campaign.',
    order: 'Most recent first, including any who snoozed.',
  },
];

const STATUS: Partial<
  Record<EmailStatus, {label: string; variant: 'default' | 'neutral' | 'success' | 'warning' | 'destructive'}>
> = {
  [EmailStatus.PENDING]: {label: 'Queued', variant: 'neutral'},
  [EmailStatus.SENDING]: {label: 'Sending', variant: 'neutral'},
  [EmailStatus.SENT]: {label: 'Sent', variant: 'default'},
  [EmailStatus.DELIVERED]: {label: 'Delivered', variant: 'default'},
  [EmailStatus.OPENED]: {label: 'Opened', variant: 'success'},
  [EmailStatus.CLICKED]: {label: 'Clicked', variant: 'success'},
  [EmailStatus.BOUNCED]: {label: 'Bounced', variant: 'destructive'},
  [EmailStatus.COMPLAINED]: {label: 'Spam report', variant: 'destructive'},
  [EmailStatus.FAILED]: {label: 'Failed', variant: 'destructive'},
  [EmailStatus.CANCELLED]: {label: 'Cancelled', variant: 'neutral'},
};

function EmailStatusBadge({recipient}: {recipient: CampaignRecipient}) {
  const status = STATUS[recipient.status] ?? {label: recipient.status, variant: 'neutral' as const};
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <Badge variant={status.variant}>{status.label}</Badge>
      {/* An opt-out has no status of its own (the email stays Delivered or Opened), so it
          rides alongside rather than replacing what happened to the email. */}
      {recipient.unsubscribedAt && <Badge variant="warning">Unsubscribed</Badge>}
    </span>
  );
}

const PAGE_SIZE = 50;

const pageKey = (campaignId: string, type: CampaignRecipientType, cursor?: string) =>
  `/campaigns/${campaignId}/recipients?type=${type}&limit=${PAGE_SIZE}${
    cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''
  }`;

interface CampaignRecipientsProps {
  campaignId: string;
  counts: CampaignRecipientCounts;
  filter: CampaignRecipientType;
  onFilterChange: (filter: CampaignRecipientType) => void;
}

/**
 * Every recipient of a sent campaign as a row, filterable by what happened to their email:
 * delivered, opened, clicked, not opened, bounced, reported as spam, or unsubscribed.
 * Selecting a row opens that contact's details and this email's full timeline.
 *
 * Forwards its ref to the card so the figures above it can scroll the reader here when
 * they pick a filter from a number.
 */
export const CampaignRecipients = forwardRef<HTMLDivElement, CampaignRecipientsProps>(function CampaignRecipients(
  {campaignId, counts, filter, onFilterChange},
  ref,
) {
  const [selected, setSelected] = useState<CampaignRecipient | null>(null);
  const active = FILTERS.find(f => f.value === filter) ?? FILTERS[0]!;

  return (
    <Card ref={ref} className="scroll-mt-6">
      <CardHeader className="space-y-3">
        <div>
          <CardTitle>Recipients</CardTitle>
          <CardDescription>{active.order}</CardDescription>
        </div>
        {/* Eight filters do not fit a phone's width; scrolling the strip beats wrapping it
            into a block that pushes the list below the fold. */}
        <div className="-mx-1 overflow-x-auto px-1 pb-1">
          <Segmented
            label="Show recipients"
            size="md"
            value={filter}
            onChange={onFilterChange}
            options={FILTERS.map(f => ({
              value: f.value,
              label: f.count ? `${f.label} ${formatCount(f.count(counts))}` : f.label,
            }))}
          />
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {/* Keyed so switching filters starts a new list instead of resuming the old one's
            cursor, and drops the pages loaded under the previous filter. */}
        <RecipientTable
          key={`${campaignId}:${filter}`}
          campaignId={campaignId}
          type={filter}
          empty={active.empty}
          onSelect={setSelected}
        />
      </CardContent>

      <RecipientDialog recipient={selected} onClose={() => setSelected(null)} />
    </Card>
  );
});

function RecipientTable({
  campaignId,
  type,
  empty,
  onSelect,
}: {
  campaignId: string;
  type: CampaignRecipientType;
  empty: string;
  onSelect: (recipient: CampaignRecipient) => void;
}) {
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  const lastCursor = cursors[cursors.length - 1];

  // The newest page, read for the Load more button. `RecipientRows` requests the same key,
  // and SWR serves both from one cache entry, so this costs no extra request.
  const {
    data: newest,
    error,
    isLoading,
  } = useSWR<CursorPaginatedResponse<CampaignRecipient>>(pageKey(campaignId, type, lastCursor), {
    revalidateOnFocus: false,
  });

  const isFirstLoad = isLoading && cursors.length === 1;
  const isEmpty = cursors.length === 1 && newest?.data.length === 0;

  if (error) {
    return (
      <div className="flex items-start gap-3 px-6 pb-6 text-sm text-red-700">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        Couldn{"'"}t load recipients. Refresh the page to try again.
      </div>
    );
  }

  if (isFirstLoad) {
    return (
      <div className="space-y-3 px-6 pb-6">
        {Array.from({length: 6}).map((_, i) => (
          <Skeleton key={i} className="h-8 w-full" />
        ))}
      </div>
    );
  }

  if (isEmpty) {
    // A counted list can be empty with a non-zero figure when its contacts were deleted
    // since: the email rows cascade away, the counter stands until the next reconcile.
    const deleted = newest?.total !== undefined && newest.total > 0;
    return (
      <p className="px-6 pb-6 text-sm text-neutral-500">
        {deleted
          ? 'These contacts have since been deleted from the project, so there is nobody left to list. The figure still counts them.'
          : empty}
      </p>
    );
  }

  return (
    <>
      <div className="border-t border-neutral-100">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-6">Contact</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="hidden md:table-cell">Sent</TableHead>
              <TableHead className="hidden sm:table-cell">Opened</TableHead>
              <TableHead className="hidden sm:table-cell pr-6">Clicked</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {cursors.map(cursor => (
              <RecipientRows
                key={cursor ?? 'first'}
                campaignId={campaignId}
                type={type}
                cursor={cursor}
                onSelect={onSelect}
              />
            ))}
          </TableBody>
        </Table>
      </div>

      {newest?.hasMore && newest.cursor && (
        <div className="border-t border-neutral-100 p-4">
          <Button
            variant="outline"
            className="w-full"
            onClick={() => setCursors(previous => [...previous, newest.cursor as string])}
          >
            Load more
          </Button>
        </div>
      )}
    </>
  );
}

function Timestamp({value, count}: {value: string | null; count?: number}) {
  if (!value) {
    return <span className="text-neutral-300">—</span>;
  }
  return (
    <span className="tabular-nums text-neutral-600" title={formatFullDateTime(new Date(value))}>
      {formatRelativeTime(value)}
      {count !== undefined && count > 1 && <span className="text-neutral-400">{` · ${count}×`}</span>}
    </span>
  );
}

/**
 * One page of rows, keyed by the cursor that produced it, so appending a page costs one
 * request for that page rather than refetching everything already on screen.
 */
function RecipientRows({
  campaignId,
  type,
  cursor,
  onSelect,
}: {
  campaignId: string;
  type: CampaignRecipientType;
  cursor?: string;
  onSelect: (recipient: CampaignRecipient) => void;
}) {
  const {data} = useSWR<CursorPaginatedResponse<CampaignRecipient>>(pageKey(campaignId, type, cursor), {
    revalidateOnFocus: false,
  });

  return (
    <>
      {data?.data.map(recipient => (
        <TableRow
          key={recipient.emailId}
          className="cursor-pointer text-sm hover:bg-neutral-50"
          onClick={() => onSelect(recipient)}
        >
          <TableCell className="max-w-[16rem] pl-6">
            {/* The row is clickable for the mouse; this button makes it reachable and
                announced for the keyboard and screen readers. */}
            <button
              type="button"
              onClick={event => {
                event.stopPropagation();
                onSelect(recipient);
              }}
              className="block max-w-full truncate rounded-sm text-left font-medium text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2"
            >
              {recipient.email}
            </button>
          </TableCell>
          <TableCell>
            <EmailStatusBadge recipient={recipient} />
          </TableCell>
          <TableCell className="hidden md:table-cell">
            <Timestamp value={recipient.sentAt} />
          </TableCell>
          <TableCell className="hidden sm:table-cell">
            <Timestamp value={recipient.openedAt} count={recipient.opens} />
          </TableCell>
          <TableCell className="hidden sm:table-cell pr-6">
            <Timestamp value={recipient.clickedAt} count={recipient.clicks} />
          </TableCell>
        </TableRow>
      ))}
    </>
  );
}

/**
 * The full picture for one recipient: this email's timeline, which the row already
 * carries, and the contact record itself, fetched when the dialog opens.
 */
function RecipientDialog({recipient, onClose}: {recipient: CampaignRecipient | null; onClose: () => void}) {
  return (
    <Dialog open={recipient !== null} onOpenChange={open => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        {recipient && <RecipientDetails recipient={recipient} />}
      </DialogContent>
    </Dialog>
  );
}

function RecipientDetails({recipient}: {recipient: CampaignRecipient}) {
  const {data: contact, error} = useSWR<Contact>(`/contacts/${recipient.contactId}`, {revalidateOnFocus: false});

  const timeline: {label: string; at: string | null; detail?: string; tone?: string}[] = [
    {label: 'Sent', at: recipient.sentAt},
    {label: 'Delivered', at: recipient.deliveredAt},
    {
      label: 'First opened',
      at: recipient.openedAt,
      detail: recipient.opens > 0 ? `${pluralize(recipient.opens, 'open')} in total` : undefined,
    },
    {
      label: 'First clicked',
      at: recipient.clickedAt,
      detail: recipient.clicks > 0 ? `${pluralize(recipient.clicks, 'click')} in total` : undefined,
    },
    {label: 'Bounced', at: recipient.bouncedAt, tone: 'text-red-700'},
    {label: 'Reported as spam', at: recipient.complainedAt, tone: 'text-red-700'},
    {label: 'Unsubscribed', at: recipient.unsubscribedAt, tone: 'text-amber-700'},
  ];
  const happened = timeline.filter(event => event.at);

  const fields =
    contact?.data && typeof contact.data === 'object' && !Array.isArray(contact.data)
      ? Object.entries(contact.data as Record<string, unknown>)
      : [];

  return (
    <>
      <DialogHeader>
        <DialogTitle className="break-all">{recipient.email}</DialogTitle>
        <DialogDescription asChild>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <EmailStatusBadge recipient={recipient} />
            {contact && <ContactStatusBadge contact={contact} showSnoozeEnd />}
          </div>
        </DialogDescription>
      </DialogHeader>

      <section className="space-y-2">
        <h3 className="text-xs font-medium uppercase tracking-wide text-neutral-500">This campaign</h3>
        {happened.length === 0 ? (
          <p className="text-sm text-neutral-500">
            {recipient.status === EmailStatus.FAILED
              ? 'This email failed to send.'
              : 'This email has not been sent yet.'}
          </p>
        ) : (
          <ol className="space-y-2 border-l border-neutral-200 pl-4">
            {happened.map(event => (
              <li key={event.label} className="text-sm">
                <span className={`font-medium ${event.tone ?? 'text-neutral-900'}`}>{event.label}</span>
                <span className="text-neutral-500">{` · ${formatFullDateTime(new Date(event.at!))}`}</span>
                {event.detail && <span className="block text-xs text-neutral-500">{event.detail}</span>}
              </li>
            ))}
          </ol>
        )}
        {recipient.error && (
          <p className="rounded-md bg-red-50 p-3 text-xs text-red-800">
            <span className="font-medium">Error: </span>
            {recipient.error}
          </p>
        )}
      </section>

      <section className="space-y-2 border-t border-neutral-100 pt-4">
        <h3 className="text-xs font-medium uppercase tracking-wide text-neutral-500">Contact</h3>
        {error && (
          <p className="text-sm text-neutral-500">This contact could not be loaded. It may have been deleted.</p>
        )}
        {!error && !contact && (
          <div className="space-y-2">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-4 w-32" />
          </div>
        )}
        {contact && (
          <dl className="grid grid-cols-[minmax(0,10rem)_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-neutral-500">Added</dt>
            <dd className="text-neutral-900">{formatFullDateTime(new Date(contact.createdAt))}</dd>
            {fields.map(([key, value]) => (
              <div key={key} className="contents">
                <dt className="truncate text-neutral-500" title={key}>
                  {key}
                </dt>
                <dd className="break-words text-neutral-900">
                  {value === null || value === undefined || value === '' ? (
                    <span className="text-neutral-300">—</span>
                  ) : typeof value === 'object' ? (
                    JSON.stringify(value)
                  ) : (
                    String(value)
                  )}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {contact && fields.length === 0 && (
          <p className="text-xs text-neutral-500">No custom fields on this contact.</p>
        )}
      </section>

      <div className="flex justify-end border-t border-neutral-100 pt-4">
        <Button asChild variant="outline" size="sm">
          <Link href={`/contacts/${recipient.contactId}`}>
            Open contact
            <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
          </Link>
        </Button>
      </div>
    </>
  );
}
