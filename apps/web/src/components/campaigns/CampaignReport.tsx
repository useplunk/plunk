import {SENDING_LIMITS} from '@plunk/shared';
import type {CampaignListItem, CampaignRecipientType, CampaignStats} from '@plunk/types';
import {Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Skeleton} from '@plunk/ui';
import {AlertCircle, Archive, ArchiveRestore, Calendar, Send, Users, XCircle} from 'lucide-react';
import {useRef, useState} from 'react';
import useSWR from 'swr';

import {formatCount, formatFullDateTime, formatPercent, formatUTCDateTime, pluralize} from '../../lib/format';
import {AnimatedNumber} from '../AnimatedNumber';
import {EmailFrame} from '../EmailFrame';
import {PageHeader} from '../PageHeader';

import {audienceLabel} from './CampaignAudience';
import {CampaignRecipients} from './CampaignRecipients';
import {CampaignStatusBadge} from './CampaignStatusBadge';
import {CancelCampaignDialog} from './CancelCampaignDialog';

interface SupportingFigure {
  label: string;
  count: (s: CampaignStats) => number;
  rate: (s: CampaignStats) => number;
  /**
   * The Recipients filter behind the figure. Set on every figure, which makes each one a
   * button that shows the contacts it counts in the Recipients card below.
   */
  drillDown?: CampaignRecipientType;
  /**
   * Set on the figures where a number is bad news. They read grey at zero -- a healthy
   * campaign should not draw the eye to three empty columns -- and turn red once they
   * pass the rate SES enforcement acts on, but only after enough of them to mean
   * something. `minCount` mirrors the 7-day warning levels in SecurityService's
   * SECURITY_THRESHOLDS.
   */
  adverse?: {warnRate: number; minCount: number};
}

/**
 * The five figures supporting the headline, in funnel order. Opens are excluded because
 * they are the headline, and "sent" because it is always 100% of itself and already
 * stated in the card description.
 *
 * Every rate is measured against sentCount, the denominator the stats endpoint documents.
 */
const SUPPORTING_FIGURES: SupportingFigure[] = [
  {label: 'Delivered', count: s => s.deliveredCount, rate: s => s.deliveryRate, drillDown: 'delivered'},
  {label: 'Clicked', count: s => s.clickedCount, rate: s => s.clickRate, drillDown: 'clicked'},
  {
    label: 'Bounced',
    count: s => s.bouncedCount,
    rate: s => s.bounceRate,
    adverse: {warnRate: SENDING_LIMITS.bounceRate.warning, minCount: 5},
    drillDown: 'bounced',
  },
  {
    label: 'Spam reports',
    count: s => s.complainedCount,
    rate: s => s.complaintRate,
    adverse: {warnRate: SENDING_LIMITS.complaintRate.warning, minCount: 3},
    drillDown: 'complained',
  },
  // No enforcement threshold applies to unsubscribes, so this one never turns red: it is
  // a cost to read, not a fault to fix.
  {
    label: 'Unsubscribed',
    count: s => s.unsubscribedCount,
    rate: s => s.unsubscribeRate,
    drillDown: 'unsubscribed',
  },
];

function figureTone(figure: SupportingFigure, s: CampaignStats): string {
  const count = figure.count(s);

  if (figure.adverse) {
    if (count === 0) return 'text-neutral-500';
    if (count >= figure.adverse.minCount && figure.rate(s) >= figure.adverse.warnRate) return 'text-red-600';
  }

  return 'text-neutral-900';
}

/** A campaign that is scheduled, going out or done: its results, its email and where it went. */
export function CampaignReport({
  campaign: c,
  onSetArchived,
  onCancelled,
}: {
  campaign: CampaignListItem;
  onSetArchived: (archived: boolean) => void;
  /** `revertPending`: the unsent emails are still being cleared before it becomes a draft. */
  onCancelled: (revertPending: boolean) => void;
}) {
  const {
    data: stats,
    error: statsError,
    mutate: mutateStats,
  } = useSWR<{data: CampaignStats}>(`/campaigns/${c.id}/stats`, {
    revalidateOnFocus: false,
    refreshInterval: c.status === 'SENDING' ? 15000 : 0,
  });

  // Which recipients the Recipients card shows. The figures above it set this and scroll
  // the reader down to it, so a number and the people behind it are one click apart.
  const [recipientFilter, setRecipientFilter] = useState<CampaignRecipientType>('all');
  const recipientsRef = useRef<HTMLDivElement>(null);
  const setRecipientList = (filter: CampaignRecipientType) => {
    setRecipientFilter(filter);
    recipientsRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'});
  };
  const [cancelling, setCancelling] = useState(false);

  const s = stats?.data;
  // Safe to add: the three counts are mutually exclusive per recipient.
  const lostContacts = s ? s.bouncedCount + s.complainedCount + s.unsubscribedCount : 0;

  // A campaign can reach SENDING before its recipient count is known, so guard the divide,
  // and clamp: sentCount is read partly from Redis and can briefly overshoot the total.
  const sendProgress = s && s.totalRecipients > 0 ? Math.min((s.sentCount / s.totalRecipients) * 100, 100) : 0;
  // A scheduled campaign has stats, but they are all zero until it starts sending.
  const hasResults = c.status === 'SENDING' || c.status === 'SENT';

  return (
    <>
      <div className="space-y-6">
        <PageHeader
          backHref="/campaigns"
          title={c.name}
          badge={
            <>
              <CampaignStatusBadge status={c.status} />
              {/* Explains, to someone who arrived by direct link, why this campaign is
                  missing from the list. */}
              {c.archived && (
                <Badge variant="neutral" className="shrink-0">
                  <Archive className="h-3 w-3" />
                  Archived
                </Badge>
              )}
            </>
          }
          description={c.description}
        >
          {c.status === 'SCHEDULED' || c.status === 'SENDING' ? (
            <Button variant="destructive" onClick={() => setCancelling(true)} className="w-full sm:w-auto">
              <XCircle />
              Cancel campaign
            </Button>
          ) : (
            /* SENT and CANCELLED: the natural place to file a campaign away, since the user has
               just finished reading its results. */
            <Button variant="outline" onClick={() => onSetArchived(!c.archived)} className="w-full sm:w-auto">
              {c.archived ? <ArchiveRestore /> : <Archive />}
              {c.archived ? 'Restore campaign' : 'Archive campaign'}
            </Button>
          )}
        </PageHeader>

        {/* Sending progress. The one place a bar belongs on this page: here it really does
            mean "part of the send is still outstanding", and it disappears once it does not. */}
        {c.status === 'SENDING' && s && (
          <Card>
            <CardContent className="pt-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h3 className="font-semibold text-neutral-900 text-lg">Sending in progress</h3>
                    <p className="text-sm text-neutral-500 mt-1 tabular-nums">
                      {formatCount(s.sentCount)} of {formatCount(s.totalRecipients)} emails sent
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-3xl font-semibold tracking-tight tabular-nums text-neutral-900">
                      {formatPercent(sendProgress, 0)}
                    </div>
                    <p className="text-xs text-neutral-500 mt-1">Complete</p>
                  </div>
                </div>
                <div
                  role="progressbar"
                  aria-valuenow={Math.round(sendProgress)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Emails sent"
                  className="w-full bg-neutral-100 rounded-full h-2 overflow-hidden"
                >
                  <div
                    className="bg-neutral-900 h-2 rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none"
                    style={{width: `${sendProgress}%`}}
                  />
                </div>
                <p className="text-xs text-neutral-400">Updating every 15 seconds</p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Results. Only from the moment sending starts: a scheduled campaign has nothing to
            report yet, and its audience and send time are already in Campaign info below. */}
        {hasResults && statsError && !s && (
          <Card className="border-red-200 bg-red-50">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 text-red-700">
                  <AlertCircle className="h-5 w-5 shrink-0" />
                  <span>Couldn{"'"}t load results. Try again in a moment.</span>
                </div>
                <Button variant="outline" size="sm" onClick={() => void mutateStats()}>
                  Try again
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {hasResults && !s && !statsError && (
          <Card>
            <CardHeader>
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-4 w-72" />
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-2">
                <Skeleton className="h-12 w-48" />
                <Skeleton className="h-4 w-72" />
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-5 border-t border-neutral-100 pt-5 sm:grid-cols-3 lg:grid-cols-5">
                {Array.from({length: 5}).map((_, i) => (
                  <div key={i} className="space-y-2">
                    <Skeleton className="h-3 w-16" />
                    <Skeleton className="h-5 w-12" />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/*
          One panel, one focal point. Opens are the headline because "did anyone read it" is
          the question this screen exists to answer; everything else is a supporting column
          under it, so the reader finds the answer before they start scanning.

          There is deliberately no bar here: on a finished campaign, readers take a part-full
          bar to mean the send itself is part-finished. A percentage that says what it measures
          cannot be misread that way.
        */}
        {hasResults && s && (
          <Card>
            <CardHeader>
              <CardTitle>Results</CardTitle>
              <CardDescription>
                {`Sent to ${pluralize(s.sentCount, 'contact')}`}
                {c.sentAt ? ` on ${formatFullDateTime(new Date(c.sentAt))}` : ''}.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div>
                {/* The headline opens its own list, the same way the supporting figures do,
                    and stays inert at zero for the same reason. */}
                {s.openedCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => setRecipientList('opened')}
                    className="-m-1 flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-md p-1 text-left underline decoration-neutral-300 underline-offset-8 transition-colors hover:decoration-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2"
                  >
                    <span className="text-4xl sm:text-5xl font-semibold tracking-tight tabular-nums text-neutral-900">
                      <AnimatedNumber value={s.openedCount} />
                    </span>
                    <span className="text-lg font-medium text-neutral-500">
                      {s.openedCount === 1 ? 'open' : 'opens'}
                    </span>
                    <span className="sr-only">{`Show the ${formatCount(s.openedCount)} recipients who opened`}</span>
                  </button>
                ) : (
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="text-4xl sm:text-5xl font-semibold tracking-tight tabular-nums text-neutral-900">
                      <AnimatedNumber value={s.openedCount} />
                    </span>
                    <span className="text-lg font-medium text-neutral-500">opens</span>
                  </div>
                )}
                <p className="mt-2 text-sm text-neutral-500">
                  {s.sentCount > 0
                    ? `${formatPercent(s.openRate)} open rate, measured against the ${pluralize(s.sentCount, 'email')} sent`
                    : 'Nothing has been sent yet'}
                  {/* Offered whenever anything was sent: the list itself says so when it is
                      empty, and there is no counter here to decide that in advance. */}
                  {s.sentCount > 0 && (
                    <>
                      {' · '}
                      <button
                        type="button"
                        onClick={() => setRecipientList('unopened')}
                        className="rounded-sm underline decoration-neutral-300 underline-offset-4 transition-colors hover:text-neutral-900 hover:decoration-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2"
                      >
                        See who didn{"'"}t open
                      </button>
                    </>
                  )}
                </p>
              </div>

              {/* Supporting figures, in funnel order. Each one filters the Recipients card
                  to the contacts behind it; a figure with nobody in it stays inert, because
                  a button that shows an empty list is a button that wasted a click. */}
              <dl className="grid grid-cols-2 gap-x-4 gap-y-5 border-t border-neutral-100 pt-5 sm:grid-cols-3 lg:grid-cols-5 lg:gap-x-0">
                {SUPPORTING_FIGURES.map(figure => {
                  const value = (
                    <>
                      <span className={`text-xl font-semibold tabular-nums ${figureTone(figure, s)}`}>
                        {formatCount(figure.count(s))}
                      </span>
                      {s.sentCount > 0 && (
                        <span className="text-xs tabular-nums text-neutral-500">{formatPercent(figure.rate(s))}</span>
                      )}
                    </>
                  );
                  const openable = figure.drillDown && figure.count(s) > 0;

                  return (
                    <div
                      key={figure.label}
                      className="lg:border-l lg:border-neutral-100 lg:pl-5 lg:first:border-l-0 lg:first:pl-0"
                    >
                      <dt className="text-xs font-medium text-neutral-500">{figure.label}</dt>
                      <dd className="mt-1">
                        {openable ? (
                          <button
                            type="button"
                            onClick={() => setRecipientList(figure.drillDown!)}
                            className="-m-1 flex items-baseline gap-1.5 rounded-md p-1 underline decoration-neutral-300 underline-offset-4 transition-colors hover:decoration-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2"
                          >
                            {value}
                            <span className="sr-only">
                              {`Show the ${formatCount(figure.count(s))} ${figure.label.toLowerCase()} recipients`}
                            </span>
                          </button>
                        ) : (
                          <span className="flex items-baseline gap-1.5">{value}</span>
                        )}
                      </dd>
                    </div>
                  );
                })}
              </dl>

              {/* Only worth a line when it happened: on a healthy campaign it is zero. */}
              {lostContacts > 0 && (
                <p className="border-t border-neutral-100 pt-4 text-xs text-neutral-500">
                  <span className="font-medium tabular-nums text-neutral-900">{formatCount(lostContacts)}</span>{' '}
                  {lostContacts === 1 ? 'contact' : 'contacts'} bounced, reported spam, or unsubscribed and no longer{' '}
                  {lostContacts === 1 ? 'receives' : 'receive'} marketing from this project.
                </p>
              )}
            </CardContent>
          </Card>
        )}

        {hasResults && s && (
          <CampaignRecipients
            ref={recipientsRef}
            campaignId={c.id}
            counts={s}
            filter={recipientFilter}
            onFilterChange={setRecipientFilter}
          />
        )}

        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Email preview</CardTitle>
              <CardDescription>How your email will appear to recipients</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="bg-neutral-50 border border-neutral-200 rounded-lg p-4 space-y-2">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <p className="text-xs text-neutral-500 uppercase tracking-wide font-medium">Subject</p>
                    <p className="text-base font-semibold text-neutral-900 mt-1">{c.subject}</p>
                  </div>
                </div>
                <div className="flex gap-6 pt-2 border-t border-neutral-200">
                  <div>
                    <p className="text-xs text-neutral-500">From</p>
                    <p className="text-sm text-neutral-900 mt-0.5">{c.from}</p>
                  </div>
                  {c.replyTo && (
                    <div>
                      <p className="text-xs text-neutral-500">Reply-To</p>
                      <p className="text-sm text-neutral-900 mt-0.5">{c.replyTo}</p>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <p className="text-sm font-medium text-neutral-700 mb-3">Message content</p>
                <div className="border-2 border-neutral-200 rounded-lg overflow-hidden bg-white">
                  <div className="max-h-96 overflow-y-auto">
                    <EmailFrame html={c.body} />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Campaign info</CardTitle>
              <CardDescription>Configuration and metadata</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="pb-3 border-b border-neutral-100">
                <p className="text-xs font-medium text-neutral-500 uppercase tracking-wide mb-2">Audience</p>
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-neutral-400" />
                  <div>
                    <p className="text-sm font-medium text-neutral-900">{audienceLabel(c, c.segment)}</p>
                    {c.audienceType === 'SEGMENT' && c.segment && (
                      <p className="text-xs text-neutral-500">{formatCount(c.segment.memberCount)} contacts</p>
                    )}
                  </div>
                </div>
              </div>

              {c.scheduledFor && (
                <div className="pb-3 border-b border-neutral-100">
                  <p className="text-xs font-medium text-neutral-500 uppercase tracking-wide mb-2">Scheduled for</p>
                  <div className="flex items-start gap-2">
                    <Calendar className="h-4 w-4 text-neutral-400 mt-0.5" />
                    <div className="space-y-2">
                      <div>
                        <p className="text-sm font-medium text-neutral-900">
                          {formatFullDateTime(new Date(c.scheduledFor))}
                        </p>
                        <p className="text-xs text-neutral-500 mt-1">
                          UTC: {formatUTCDateTime(new Date(c.scheduledFor))}
                        </p>
                      </div>
                      {c.status === 'SCHEDULED' && (
                        <p className="text-xs text-neutral-500">Recipient count will be recalculated at send time</p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {c.sentAt && (
                <div className="pb-3 border-b border-neutral-100">
                  <p className="text-xs font-medium text-neutral-500 uppercase tracking-wide mb-2">Sent on</p>
                  <div className="flex items-center gap-2">
                    <Send className="h-4 w-4 text-neutral-400" />
                    <p className="text-sm font-medium text-neutral-900">{formatFullDateTime(new Date(c.sentAt))}</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <CancelCampaignDialog
        campaign={cancelling ? c : null}
        sentCount={s?.sentCount ?? 0}
        onClose={() => setCancelling(false)}
        onCancelled={onCancelled}
      />
    </>
  );
}
