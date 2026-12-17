import type {
  DeliverabilityCause,
  DeliverabilityInsights,
  DeliverabilityIssue,
  DeliverabilitySource,
} from '@plunk/types';
import {Button, cn, ConfirmDialog, Skeleton} from '@plunk/ui';
import {ChevronDown, CircleCheck, UserMinus} from 'lucide-react';
import Link from 'next/link';
import type {ReactNode} from 'react';
import {useState} from 'react';
import {toast} from 'sonner';
import useSWR from 'swr';

import {formatCount, pluralize} from '../../lib/format';
import {errorText, network} from '../../lib/network';

interface CauseCopy {
  label: string;
  /** What the sender can do about it. */
  fix: ReactNode;
  /** Nothing for the sender to do: the address was suppressed, or the receiving side decided. Listed after the rest. */
  informational?: boolean;
}

const linkClass =
  'font-medium text-neutral-900 underline decoration-neutral-300 underline-offset-4 hover:decoration-neutral-900';

const CAUSES: Record<DeliverabilityCause, CauseCopy> = {
  spam: {
    label: 'Blocked as spam',
    fix: 'Spam filters rejected the content or the links. They react to link shorteners, links to domains with a poor reputation, image-only emails and heavy sales wording. If these went to people who never signed up, stop sending to that list.',
  },
  complaint: {
    label: 'Marked as spam',
    fix: (
      <>
        Recipients reported the email. Send only what people signed up for, and make unsubscribing easy. Gmail doesn’t
        report individual complaints, so these come from Yahoo, Microsoft and smaller providers. For Gmail, use{' '}
        <a href="https://postmaster.google.com" target="_blank" rel="noreferrer" className={linkClass}>
          Google Postmaster Tools
        </a>
        .
      </>
    ),
  },
  authentication: {
    label: 'Failed authentication',
    fix: (
      <>
        The receiving server couldn’t confirm the email came from your domain. Send from a domain that’s verified in
        Plunk and check its records under{' '}
        <Link href="/settings?tab=domains" className={linkClass}>
          Domains
        </Link>
        . If the domain has a DMARC record, the From address has to use that same domain.
      </>
    ),
  },
  blocklisted: {
    label: 'Domain on a blocklist',
    fix: 'Your sending domain or a domain you link to is on a blocklist. Look them up on a checker such as Spamhaus, replace links to listed domains, and request removal for your own.',
  },
  rate_limited: {
    label: 'Slowed down by the provider',
    fix: 'The provider limited how fast it accepts your email. Spread large sends over time; Gmail does this when volume jumps suddenly or recipients ignore the email.',
  },
  unreachable: {
    label: 'Domain unreachable',
    fix: 'The recipient’s domain has no working mail server. These are usually typos or old company domains, and sending again won’t get through.',
  },
  mailbox_full: {
    label: 'Mailbox full',
    fix: 'The recipient’s inbox is out of space. A mailbox that stays full is usually abandoned.',
  },
  recipient_policy: {
    label: 'Refused by the recipient’s server',
    fix: 'Usually nothing to do. These are company or school mailboxes that only accept approved senders, forward mail elsewhere or limit message size.',
    informational: true,
  },
  invalid_address: {
    label: 'Address doesn’t exist',
    fix: 'Plunk unsubscribes a contact after its first hard bounce. If there are many, check where the addresses come from, such as a signup form without validation or an imported list.',
    informational: true,
  },
  suppressed: {
    label: 'Previously failed address',
    fix: 'Nothing to do. The address bounced or reported spam before, so the email wasn’t sent and the contact was unsubscribed.',
    informational: true,
  },
  other: {
    label: 'Other',
    fix: 'Responses that don’t match a known cause. The server response shows what the receiving server said.',
    informational: true,
  },
};

const SOURCE_TYPE: Record<DeliverabilitySource['type'], string> = {
  campaign: 'Campaign',
  template: 'Template',
  subject: 'Subject',
};

function share(count: number, sent: number): string {
  if (sent === 0) return '–';
  const percent = (count / sent) * 100;
  if (percent < 0.1) return '<0.1%';
  return `${percent < 10 ? percent.toFixed(1) : Math.round(percent)}%`;
}

const total = (issues: DeliverabilityIssue[]) => issues.reduce((sum, issue) => sum + issue.count, 0);
const bySize = (a: DeliverabilityIssue, b: DeliverabilityIssue) => b.count - a.count;

/**
 * Settings → Security → why emails didn't arrive in the last 30 days: every failure as one bar,
 * then one row per cause, those to act on first. A row opens in place with what to do, what sent
 * the emails, who rejected them and what the receiving server said.
 */
export function DeliveryIssues({projectId}: {projectId: string}) {
  const {data, error, isLoading, mutate} = useSWR<{data: DeliverabilityInsights}>(
    `/projects/${projectId}/security/deliverability`,
    {revalidateOnFocus: false},
  );
  const [open, setOpen] = useState<DeliverabilityCause | null>(null);
  const [hovered, setHovered] = useState<DeliverabilityCause | null>(null);
  const [confirming, setConfirming] = useState(false);

  const insights = data?.data;
  const issues = insights?.issues ?? [];
  const toFix = issues.filter(issue => !CAUSES[issue.cause].informational).sort(bySize);
  const noAction = issues.filter(issue => CAUSES[issue.cause].informational).sort(bySize);
  const repeat = insights?.repeatSoftBounces ?? 0;
  // Hover only: an open row shouldn't fade the others, or they read as disabled.
  const highlighted = hovered;

  const unsubscribe = async () => {
    try {
      const response = await network.fetch<{data: {updated: number}}>(
        'POST',
        `/projects/${projectId}/security/deliverability/unsubscribe-repeat-bounces`,
      );
      const {updated} = response.data;
      toast.success(`Unsubscribed ${pluralize(updated, 'contact')}`);
      await mutate();
    } catch (err) {
      toast.error(errorText(err, 'Couldn’t unsubscribe the contacts. Try again.'));
    }
  };

  const row = (issue: DeliverabilityIssue) => (
    <Cause
      key={issue.cause}
      issue={issue}
      sent={insights?.sent ?? 0}
      open={open === issue.cause}
      dimmed={highlighted !== null && highlighted !== issue.cause}
      onHover={setHovered}
      onToggle={() => setOpen(current => (current === issue.cause ? null : issue.cause))}
    />
  );

  return (
    <div className="border-t border-neutral-200 px-6 pt-5 pb-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h3 className="text-sm font-medium text-neutral-900">Why emails didn’t arrive</h3>
        {insights && insights.sent > 0 && issues.length > 0 && (
          <p className="text-xs text-neutral-500 tabular-nums">
            {formatCount(total(issues))} of {formatCount(insights.sent)} sent in the last 30 days
          </p>
        )}
      </div>

      {isLoading && !insights ? (
        <div className="mt-4 space-y-3" aria-label="Loading delivery issues">
          <Skeleton className="h-2 w-full rounded-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-2/3" />
        </div>
      ) : error && !insights ? (
        <p className="mt-2 text-sm text-neutral-500">Couldn’t load delivery issues. Refresh the page to try again.</p>
      ) : !insights || issues.length === 0 ? (
        <p className="mt-2 flex items-center gap-2 text-sm text-neutral-600">
          <CircleCheck aria-hidden className="h-4 w-4 shrink-0 text-green-600" />
          {insights?.sent
            ? `All ${formatCount(insights.sent)} emails from the last 30 days were accepted.`
            : 'Nothing was sent in the last 30 days.'}
        </p>
      ) : (
        <>
          <div
            aria-hidden
            className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full"
            onMouseLeave={() => setHovered(null)}
          >
            {[...toFix, ...noAction].map(issue => (
              <span
                key={issue.cause}
                onMouseEnter={() => setHovered(issue.cause)}
                className={cn(
                  'h-full min-w-1 transition-opacity duration-150',
                  CAUSES[issue.cause].informational ? 'bg-neutral-300' : 'bg-neutral-900',
                  highlighted && highlighted !== issue.cause && 'opacity-20',
                )}
                style={{flexGrow: issue.count, flexBasis: 0}}
              />
            ))}
          </div>
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-500 tabular-nums">
            {toFix.length > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="h-2 w-2 rounded-[2px] bg-neutral-900" />
                To fix {formatCount(total(toFix))}
              </span>
            )}
            {noAction.length > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="h-2 w-2 rounded-[2px] bg-neutral-300" />
                No action needed {formatCount(total(noAction))}
              </span>
            )}
          </p>

          <div className="-mx-3 mt-4">
            {toFix.length > 0 && <ul className="space-y-0.5">{toFix.map(row)}</ul>}
            {noAction.length > 0 && (
              <>
                <h4 className={cn('px-3 pb-1 text-xs font-medium text-neutral-500', toFix.length > 0 && 'mt-4')}>
                  No action needed
                </h4>
                <ul className="space-y-0.5">{noAction.map(row)}</ul>
              </>
            )}
          </div>

          {repeat > 0 && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-lg border border-neutral-200 px-4 py-3">
              <p className="max-w-prose text-sm text-pretty text-neutral-600">
                <span className="font-medium text-neutral-900 tabular-nums">
                  {pluralize(repeat, 'contact keeps', 'contacts keep')} bouncing
                </span>{' '}
                for a full mailbox or an unreachable domain, 3 times or more.
              </p>
              <Button type="button" variant="outline" size="sm" onClick={() => setConfirming(true)}>
                <UserMinus />
                Unsubscribe {repeat === 1 ? 'it' : 'them'}
              </Button>
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        onConfirm={unsubscribe}
        title={`Unsubscribe ${pluralize(repeat, 'contact')}?`}
        description="They stop getting campaigns and marketing workflow emails. Transactional email still goes out. You can subscribe them again from Contacts."
        icon={UserMinus}
        confirmText="Unsubscribe"
        loadingText="Unsubscribing…"
      />
    </div>
  );
}

function Cause({
  issue,
  sent,
  open,
  dimmed,
  onHover,
  onToggle,
}: {
  issue: DeliverabilityIssue;
  sent: number;
  open: boolean;
  dimmed: boolean;
  onHover: (cause: DeliverabilityCause | null) => void;
  onToggle: () => void;
}) {
  const copy = CAUSES[issue.cause];
  const panelId = `delivery-issue-${issue.cause}`;

  return (
    <li
      className={cn('rounded-lg transition-colors duration-150', open && 'bg-neutral-50')}
      onMouseEnter={() => onHover(issue.cause)}
      onMouseLeave={() => onHover(null)}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={panelId}
        className={cn(
          'cursor-pointer flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:outline-none',
          !open && 'hover:bg-neutral-50',
        )}
      >
        <span
          aria-hidden
          className={cn(
            'h-2.5 w-2.5 shrink-0 rounded-[3px] transition-opacity duration-150',
            copy.informational ? 'bg-neutral-300' : 'bg-neutral-900',
            dimmed && 'opacity-20',
          )}
        />
        <span
          className={cn(
            'min-w-0 flex-1 truncate text-sm font-medium',
            copy.informational ? 'text-neutral-600' : 'text-neutral-900',
          )}
        >
          {copy.label}
        </span>
        <span className="text-sm text-neutral-900 tabular-nums">{formatCount(issue.count)}</span>
        <span className="hidden w-12 text-right text-xs text-neutral-500 tabular-nums sm:block">
          {share(issue.count, sent)}
        </span>
        <ChevronDown
          aria-hidden
          className={cn(
            'h-4 w-4 shrink-0 text-neutral-400 transition-transform duration-200 ease-out',
            open && 'rotate-180',
          )}
        />
      </button>

      {/* Rows animate open from 0fr to 1fr; the closed panel stays out of the tab order and the accessibility tree. */}
      <div
        id={panelId}
        inert={!open}
        className="grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none"
        style={{gridTemplateRows: open ? '1fr' : '0fr'}}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="pr-4 pb-4 pl-[2.125rem]">
            <p className="max-w-prose text-sm leading-6 text-pretty text-neutral-700">{copy.fix}</p>

            {(issue.sources.length > 0 || issue.providers.length > 0) && (
              <div className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-2">
                {issue.sources.length > 0 && (
                  <BarList
                    title="Sent by"
                    rows={issue.sources.map(source => ({
                      key: `${source.type}:${source.id ?? source.name}`,
                      label: (
                        <>
                          <SourceName source={source} />
                          <span className="shrink-0 text-xs text-neutral-500">{SOURCE_TYPE[source.type]}</span>
                        </>
                      ),
                      count: source.count,
                    }))}
                  />
                )}
                {issue.providers.length > 0 && (
                  <BarList
                    title="Rejected by"
                    rows={issue.providers.map(provider => ({
                      key: provider.name,
                      label: <span className="truncate text-neutral-900">{provider.name}</span>,
                      count: provider.count,
                    }))}
                  />
                )}
              </div>
            )}

            {issue.example && (
              <div className="mt-4">
                <h5 className="text-xs font-medium text-neutral-500">Server response</h5>
                <code className="mt-1.5 block max-h-28 overflow-auto rounded-md border border-neutral-200 bg-white px-3 py-2 font-mono text-xs leading-5 break-words whitespace-pre-wrap text-neutral-700">
                  {issue.example}
                </code>
              </div>
            )}
          </div>
        </div>
      </div>
    </li>
  );
}

/** Labelled counts with a bar behind each, scaled to the largest. */
function BarList({title, rows}: {title: string; rows: {key: string; label: ReactNode; count: number}[]}) {
  const top = Math.max(...rows.map(row => row.count), 1);
  return (
    <div className="min-w-0">
      <h5 className="text-xs font-medium text-neutral-500">{title}</h5>
      <ul className="mt-1.5 space-y-1">
        {rows.map(row => (
          <li key={row.key} className="relative flex items-center gap-2 overflow-hidden rounded-md px-2 py-1 text-sm">
            <span
              aria-hidden
              className="absolute inset-y-0 left-0 rounded-md bg-neutral-200/70"
              style={{width: `${(row.count / top) * 100}%`}}
            />
            <span className="relative flex min-w-0 flex-1 items-baseline gap-2">{row.label}</span>
            <span className="relative shrink-0 text-neutral-600 tabular-nums">{formatCount(row.count)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SourceName({source}: {source: DeliverabilitySource}) {
  if (!source.id) {
    const deleted = source.type !== 'subject';
    return (
      <span className={cn('min-w-0 truncate', deleted ? 'text-neutral-500' : 'text-neutral-900')}>{source.name}</span>
    );
  }
  const href = source.type === 'campaign' ? `/campaigns/${source.id}` : `/templates/${source.id}`;
  return (
    <Link href={href} className="min-w-0 truncate text-neutral-900 underline-offset-4 hover:underline">
      {source.name}
    </Link>
  );
}
