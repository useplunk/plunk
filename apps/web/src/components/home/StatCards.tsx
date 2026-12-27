import type {ActivityEmailStats, ProjectSecurityMetrics, SecurityLevel} from '@plunk/types';
import {Card, CardDescription, CardHeader, CardTitle, cn, Skeleton, transitionBase} from '@plunk/ui';
import {motion} from 'framer-motion';
import {ArrowDownRight, ArrowUpRight, type LucideIcon, Mail, Minus, TrendingUp, Users} from 'lucide-react';
import {type ReactNode, useMemo} from 'react';
import useSWR from 'swr';

import {formatPercent} from '../../lib/format';
import type {useDashboardStats} from '../../lib/hooks/useDashboardStats';
import {formatBounceRate, formatComplaintRate, sendingLevel} from '../../lib/sendingHealth';
import {AnimatedNumber} from '../AnimatedNumber';

/** The four figures at the top of the home page. */
export function StatCards({
  stats,
  securityMetrics,
}: {
  stats: ReturnType<typeof useDashboardStats>;
  securityMetrics: ProjectSecurityMetrics | undefined;
}) {
  const previous = usePreviousStats();

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
      <StatCard index={0} name="Total contacts" corner={<CornerIcon icon={Users} />}>
        <Figure value={stats.totalContacts} isLoading={stats.contactsLoading} />
      </StatCard>
      <StatCard index={1} name="Emails sent" corner={<CornerIcon icon={Mail} />}>
        <Figure value={stats.totalEmailsSent} isLoading={stats.emailsLoading} />
        <Trend current={stats.totalEmailsSent} previous={previous?.totalEmailsSent} />
      </StatCard>
      <StatCard index={2} name="Open rate" corner={<CornerIcon icon={TrendingUp} />}>
        <Figure value={stats.openRate} isLoading={stats.emailsLoading} format={formatPercent} />
        {stats.openRate === null ? (
          <p className="mt-1 text-xs text-neutral-500">Sent without open tracking</p>
        ) : (
          <Trend current={stats.openRate} previous={previous?.openRate} />
        )}
      </StatCard>
      <DeliverabilityCard index={3} metrics={securityMetrics} />
    </div>
  );
}

/**
 * The 30 days before the last 30. Rounded to the UTC day, so the URL, and with it the API's cache
 * key, stays the same for everyone in the project all day.
 */
function usePreviousStats() {
  const url = useMemo(() => {
    const daysAgo = (days: number) => {
      const date = new Date();
      date.setUTCHours(0, 0, 0, 0);
      date.setUTCDate(date.getUTCDate() - days);
      return encodeURIComponent(date.toISOString());
    };
    return `/activity/stats?emailsOnly=true&startDate=${daysAgo(60)}&endDate=${daysAgo(30)}`;
  }, []);

  return useSWR<ActivityEmailStats>(url, {revalidateOnFocus: false, dedupingInterval: 5 * 60 * 1000}).data;
}

function StatCard({
  index,
  name,
  corner,
  children,
}: {
  index: number;
  name: string;
  corner: ReactNode;
  children: ReactNode;
}) {
  return (
    <motion.div
      initial={{opacity: 0, y: 4}}
      animate={{opacity: 1, y: 0}}
      transition={{...transitionBase, delay: index * 0.04}}
      className="group"
    >
      <Card className="relative overflow-hidden h-full transition-colors duration-200 hover:border-neutral-300">
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardDescription>{name}</CardDescription>
            {corner}
          </div>
          {children}
        </CardHeader>
      </Card>
    </motion.div>
  );
}

function CornerIcon({icon: Icon}: {icon: LucideIcon}) {
  return (
    <div className="flex h-7 w-7 items-center justify-center rounded-md bg-neutral-50 border border-neutral-200/60 transition-colors duration-200 group-hover:bg-neutral-900 group-hover:border-neutral-900">
      <Icon className="h-3.5 w-3.5 text-neutral-500 transition-colors duration-200 group-hover:text-white" />
    </div>
  );
}

/** A figure that is undefined until it loads, and when it couldn't. Null when there is nothing to measure. */
function Figure({
  value,
  isLoading,
  format,
}: {
  value: number | null | undefined;
  isLoading: boolean;
  format?: (value: number) => string;
}) {
  return (
    <CardTitle className="text-2xl tabular-nums">
      {isLoading ? (
        <Skeleton className="h-7 w-16" />
      ) : value === undefined || value === null ? (
        <span className="text-neutral-400">—</span>
      ) : (
        <AnimatedNumber value={value} format={format} />
      )}
    </CardTitle>
  );
}

const TREND = {
  up: {icon: ArrowUpRight, style: 'bg-emerald-50 text-emerald-700'},
  down: {icon: ArrowDownRight, style: 'bg-red-50 text-red-700'},
  flat: {icon: Minus, style: 'bg-neutral-100 text-neutral-600'},
};

function trend(current: number, previous: number): {direction: keyof typeof TREND; text: string} {
  if (previous === 0) return {direction: 'up', text: 'New'};
  const change = ((current - previous) / previous) * 100;
  const size = Math.abs(change);
  if (size < 0.5) return {direction: 'flat', text: 'No change'};
  return {direction: change > 0 ? 'up' : 'down', text: formatPercent(size, size >= 100 ? 0 : 1)};
}

function Trend({current, previous}: {current: number | undefined; previous: number | null | undefined}) {
  if (current === undefined || previous === undefined || previous === null) return null;
  if (current === 0 && previous === 0) return <p className="mt-1 text-xs text-neutral-400">No data yet</p>;

  const {direction, text} = trend(current, previous);
  const {icon: Icon, style} = TREND[direction];

  return (
    <div className="mt-2 flex items-center gap-2 text-xs">
      <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium tabular-nums', style)}>
        <Icon className="h-3 w-3" strokeWidth={2.5} />
        {text}
      </span>
      <span className="text-neutral-400">vs previous 30d</span>
    </div>
  );
}

const HEALTH: Record<SecurityLevel | 'unknown', {label: string; dot: string; text: string}> = {
  healthy: {label: 'Healthy', dot: 'bg-emerald-500', text: 'text-emerald-700'},
  warning: {label: 'Watch', dot: 'bg-amber-500', text: 'text-amber-700'},
  critical: {label: 'Critical', dot: 'bg-red-500', text: 'text-red-700'},
  unknown: {label: 'No data yet', dot: 'bg-neutral-300', text: 'text-neutral-500'},
};

function DeliverabilityCard({index, metrics}: {index: number; metrics: ProjectSecurityMetrics | undefined}) {
  // The last 7 days, or everything when nothing was sent in them
  const isRecent = metrics !== undefined && metrics.status.sevenDay.total > 0;
  const window = isRecent ? metrics.status.sevenDay : metrics?.status.allTime;
  const sent = window && window.total > 0 ? window : undefined;

  const level = metrics && sent ? sendingLevel(metrics.status) : 'unknown';
  const health = HEALTH[level];

  return (
    <StatCard
      index={index}
      name="Deliverability"
      corner={
        <div className="inline-flex items-center gap-1.5 rounded-full bg-neutral-50 border border-neutral-200/60 px-2 py-0.5">
          <span className="relative flex h-1.5 w-1.5">
            {level === 'healthy' && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
            )}
            <span className={cn('relative inline-flex h-1.5 w-1.5 rounded-full', health.dot)} />
          </span>
          <span className={cn('text-[11px] font-medium', health.text)}>{health.label}</span>
        </div>
      }
    >
      <Figure
        value={sent && ((sent.total - sent.bounces) / sent.total) * 100}
        isLoading={!metrics}
        format={formatPercent}
      />
      <p className="mt-1 text-xs text-neutral-500">
        {sent ? 'delivered' : 'No emails sent yet'}
        {sent && <span className="text-neutral-400"> · {isRecent ? 'Last 7 days' : 'All time'}</span>}
      </p>
      {sent && (
        <div className="mt-1 flex items-center gap-4 text-[11px] text-neutral-500 tabular-nums">
          <span className="inline-flex items-center gap-1.5">
            Bounce <span className="font-medium text-neutral-700">{formatBounceRate(sent.bounceRate)}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            Complaint <span className="font-medium text-neutral-700">{formatComplaintRate(sent.complaintRate)}</span>
          </span>
        </div>
      )}
    </StatCard>
  );
}
