import type {ProjectSecurityMetrics, SecurityLevel} from '@plunk/types';
import {cn} from '@plunk/ui';
import {Ban, CircleAlert, CircleCheck, TriangleAlert} from 'lucide-react';

import {formatCount, formatPercent} from '../lib/format';
import {DeliveryIssues} from './DeliveryIssues';

/**
 * The 7-day limits SecurityService enforces (BOUNCE_7DAY_* and COMPLAINT_7DAY_*): a warning at the
 * first, and the project can be disabled at the second.
 */
const LIMITS = {
  bounces: {warning: 5, critical: 10, digits: 2},
  complaints: {warning: 0.075, critical: 0.15, digits: 3},
} as const;

type RateMetric = keyof typeof LIMITS;

type Verdict = SecurityLevel | 'disabled';

const VERDICT: Record<Verdict, {title: string; body: string; icon: typeof CircleCheck; tile: string}> = {
  healthy: {
    title: 'Sending is healthy',
    body: 'Bounces and spam reports are well under the limits.',
    icon: CircleCheck,
    tile: 'bg-green-50 text-green-600',
  },
  warning: {
    title: 'Close to a limit',
    body: 'Fix the causes below before your next large send.',
    icon: TriangleAlert,
    tile: 'bg-amber-50 text-amber-600',
  },
  critical: {
    title: 'Over a limit',
    body: 'If the rate stays there, the project is disabled. Fix the causes below first.',
    icon: CircleAlert,
    tile: 'bg-red-50 text-red-600',
  },
  disabled: {
    title: 'Project disabled',
    body: 'This project can’t send email. Contact support to find out why.',
    icon: Ban,
    tile: 'bg-red-50 text-red-600',
  },
};

const LEVEL_TEXT: Record<SecurityLevel, string> = {
  healthy: 'text-neutral-900',
  warning: 'text-amber-700',
  critical: 'text-red-700',
};

const LEVEL_FILL: Record<SecurityLevel, string> = {
  healthy: 'bg-neutral-900',
  warning: 'bg-amber-500',
  critical: 'bg-red-600',
};

function overallLevel(status: ProjectSecurityMetrics['status']): SecurityLevel {
  if (status.violations.length > 0) return 'critical';
  if (status.warnings.length > 0) return 'warning';
  return 'healthy';
}

/** Settings → Security: a verdict, the two rates against their limits, then why emails didn't arrive. */
export function SecuritySettings({projectId, metrics}: {projectId: string; metrics: ProjectSecurityMetrics}) {
  const {status, levels, isDisabled} = metrics;
  const overall = overallLevel(status);
  const verdict = VERDICT[isDisabled ? 'disabled' : overall];
  const Icon = verdict.icon;

  // A rate can pass the disable limit with too few bounces or complaints to count (SecurityService's
  // MIN_* counts); then it's only a warning, and it shouldn't look worse than the verdict.
  const capped = (level: SecurityLevel): SecurityLevel =>
    level === 'critical' && overall !== 'critical' ? 'warning' : level;

  return (
    <section className="overflow-hidden rounded-lg border border-neutral-200 bg-white shadow-sm">
      <header className="flex items-center gap-4 px-6 py-5">
        <span aria-hidden className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-full', verdict.tile)}>
          <Icon className="h-5 w-5" strokeWidth={2} />
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-semibold tracking-tight text-balance text-neutral-900">{verdict.title}</h2>
          <p className="mt-0.5 text-sm text-pretty text-neutral-500">{verdict.body}</p>
        </div>
      </header>

      <dl className="grid border-t border-neutral-200 sm:grid-cols-2">
        <Rate
          label="Bounce rate"
          metric="bounces"
          rate={status.sevenDay.bounceRate}
          count={status.sevenDay.bounces}
          total={status.sevenDay.total}
          allTime={status.allTime.bounceRate}
          level={capped(levels.bounce7Day)}
        />
        <Rate
          label="Complaint rate"
          metric="complaints"
          rate={status.sevenDay.complaintRate}
          count={status.sevenDay.complaints}
          total={status.sevenDay.total}
          allTime={status.allTime.complaintRate}
          level={capped(levels.complaint7Day)}
        />
      </dl>

      <DeliveryIssues projectId={projectId} />
    </section>
  );
}

function formatRate(metric: RateMetric, rate: number): string {
  return formatPercent(rate, LIMITS[metric].digits);
}

function Rate({
  label,
  metric,
  rate,
  count,
  total,
  allTime,
  level,
}: {
  label: string;
  metric: RateMetric;
  rate: number;
  count: number;
  total: number;
  allTime: number;
  level: SecurityLevel;
}) {
  return (
    <div className="border-neutral-200 px-6 pt-4 pb-5 not-first:border-t sm:not-first:border-t-0 sm:not-first:border-l">
      <dt className="text-sm font-medium text-neutral-900">{label}</dt>
      <dd>
        <span className={cn('mt-1 block text-2xl font-semibold tracking-tight tabular-nums', LEVEL_TEXT[level])}>
          {formatRate(metric, rate)}
        </span>
        <span className="mt-0.5 block text-xs text-neutral-500 tabular-nums">
          {formatCount(count)} of {formatCount(total)} emails in the last 7 days · all time{' '}
          {formatRate(metric, allTime)}
        </span>
        <RateMeter metric={metric} rate={rate} level={level} />
      </dd>
    </div>
  );
}

/**
 * A rate drawn against its two limits. The track runs to 1.25× the disable limit so both ticks
 * sit inside it; a rate past the end fills the track.
 */
function RateMeter({metric, rate, level}: {metric: RateMetric; rate: number; level: SecurityLevel}) {
  const {warning, critical} = LIMITS[metric];
  const max = critical * 1.25;
  const position = (value: number) => `${Math.min(100, (value / max) * 100)}%`;
  // A tiny non-zero rate still shows a sliver, so 0.01% doesn't read as zero.
  const fill = rate > 0 ? `max(4px, ${position(rate)})` : '0px';

  return (
    <div className="mt-4">
      <span className="sr-only">
        Warning at {warning}%, disabled at {critical}%.
      </span>
      <div aria-hidden className="relative h-1.5 rounded-full bg-neutral-100">
        <div
          className={cn('absolute inset-y-0 left-0 rounded-full transition-[width] duration-500 ease-out', LEVEL_FILL[level])}
          style={{width: fill}}
        />
        {[warning, critical].map(limit => (
          <span key={limit} className="absolute -top-1 -bottom-1 w-px bg-neutral-300" style={{left: position(limit)}} />
        ))}
      </div>
      <div aria-hidden className="relative mt-2 h-4 text-[11px] whitespace-nowrap text-neutral-500 tabular-nums">
        <span className="absolute -translate-x-1/2" style={{left: position(warning)}}>
          Warning {warning}%
        </span>
        <span className="absolute -translate-x-1/2" style={{left: position(critical)}}>
          Disabled {critical}%
        </span>
      </div>
    </div>
  );
}
