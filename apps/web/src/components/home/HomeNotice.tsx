import {Button} from '@plunk/ui';
import type {ProjectRecord, ProjectSecurityMetrics, SecurityLevel} from '@plunk/types';
import {AlertTriangle, Ban, MailCheck, Sparkles} from 'lucide-react';
import type {LucideIcon} from 'lucide-react';
import Link from 'next/link';
import type {ReactNode} from 'react';

import {disabledProject} from '../../lib/projectDisabled';
import {formatBounceRate, formatComplaintRate, sendingLevel} from '../../lib/sendingHealth';

import {ResendVerificationButton} from '../auth/ResendVerificationButton';

type Tone = 'critical' | 'warning' | 'neutral';

interface Notice {
  tone: Tone;
  icon: LucideIcon;
  title: string;
  body: string;
  /** Secondary line, for context that matters less than the fix. */
  note?: string;
  action: ReactNode;
}

const TONE_STYLES: Record<Tone, {container: string; icon: string; body: string; note: string}> = {
  // Tone lives in the icon; the card and its tile stay neutral so the notice sits with the
  // rest of the dashboard instead of shouting over it. Only a critical notice gets a tint.
  critical: {
    container: 'border-red-100 bg-red-50/40',
    icon: 'bg-red-100/70 text-red-600',
    body: 'text-neutral-600',
    note: 'text-neutral-500',
  },
  warning: {
    container: 'border-neutral-200 bg-white',
    icon: 'border border-neutral-200/60 bg-neutral-50 text-amber-600',
    body: 'text-neutral-600',
    note: 'text-neutral-500',
  },
  neutral: {
    container: 'border-neutral-200 bg-white',
    icon: 'border border-neutral-200/60 bg-neutral-50 text-neutral-500',
    body: 'text-neutral-500',
    note: 'text-neutral-400',
  },
};

const LEVEL_RANK: Record<SecurityLevel, number> = {healthy: 0, warning: 1, critical: 2};

type Metric = 'bounce' | 'complaint';

/**
 * Picks the metric to headline: the worst level wins, and the 7-day window beats all-time on a
 * tie because it's the one the owner can still move. Returns null when no rate is elevated,
 * which happens when enforcement tripped on the (deliberately undisclosed) new-project ceilings.
 */
function worstMetric(metrics: ProjectSecurityMetrics) {
  const {levels, status} = metrics;
  const candidates = [
    {
      metric: 'bounce' as Metric,
      level: levels.bounce7Day,
      rate: status.sevenDay.bounceRate,
      window: 'over the last 7 days',
    },
    {
      metric: 'complaint' as Metric,
      level: levels.complaint7Day,
      rate: status.sevenDay.complaintRate,
      window: 'over the last 7 days',
    },
    {
      metric: 'bounce' as Metric,
      level: levels.bounceAllTime,
      rate: status.allTime.bounceRate,
      window: 'across all your sends',
    },
    {
      metric: 'complaint' as Metric,
      level: levels.complaintAllTime,
      rate: status.allTime.complaintRate,
      window: 'across all your sends',
    },
  ];
  const worst = candidates.reduce((best, c) => (LEVEL_RANK[c.level] > LEVEL_RANK[best.level] ? c : best));
  return worst.level === 'healthy' ? null : worst;
}

const METRIC_ADVICE: Record<Metric, string> = {
  bounce: 'Remove invalid and inactive addresses before your next send.',
  complaint: 'Only email contacts who opted in, and make unsubscribing easy.',
};

function securityNotice(metrics: ProjectSecurityMetrics): Notice | null {
  const level = sendingLevel(metrics.status);
  if (level === 'healthy') return null;
  const isCritical = level === 'critical';

  const worst = worstMetric(metrics);
  const consequence = isCritical
    ? 'Sending may be paused if it stays this high.'
    : 'It’s above what we consider healthy.';

  return {
    tone: isCritical ? 'critical' : 'warning',
    icon: AlertTriangle,
    title: worst
      ? worst.metric === 'bounce'
        ? `Bounce rate is ${formatBounceRate(worst.rate)}`
        : `Complaint rate is ${formatComplaintRate(worst.rate)}`
      : 'Unusually many bounces or complaints',
    body: worst
      ? `That’s ${worst.window}. ${consequence} ${METRIC_ADVICE[worst.metric]}`
      : `${isCritical ? 'Sending may be paused if this continues.' : 'Keep an eye on it.'} Check that your contacts opted in and that their addresses are valid.`,
    action: (
      <Button asChild size="sm" variant="outline">
        <Link href="/settings?tab=security">Review deliverability</Link>
      </Button>
    ),
  };
}

function disabledNotice(reason: ProjectRecord['disabledReason']): Notice {
  const copy = disabledProject(reason);
  return {
    tone: 'critical',
    icon: Ban,
    title: 'Sending is paused for this project',
    body: copy.body,
    note: 'You can still view your data, but nothing can be created, changed or sent.',
    action: (
      <Button asChild size="sm" variant="outline">
        <Link href={`/settings?tab=${copy.settingsTab}`}>{copy.action}</Link>
      </Button>
    ),
  };
}

const VERIFY_EMAIL_NOTICE: Notice = {
  tone: 'warning',
  icon: MailCheck,
  title: 'Verify your email address',
  body: 'Click the link we sent to your inbox to unlock all features.',
  action: <ResendVerificationButton size="sm" variant="outline" />,
};

const UPSELL_NOTICE: Notice = {
  tone: 'neutral',
  icon: Sparkles,
  title: 'Send emails without Plunk branding',
  body: 'Emails on the free plan include a “Powered by Plunk” badge. Upgrade to remove it.',
  action: (
    <Button asChild size="sm">
      <Link href="/settings?tab=billing">Upgrade</Link>
    </Button>
  ),
};

interface HomeNoticeProps {
  project: ProjectRecord | null;
  securityMetrics: ProjectSecurityMetrics | undefined;
  emailVerificationRequired: boolean;
  billingEnabled: boolean;
}

/**
 * The single notice shown between the greeting and the figures. Only the most pressing one renders, so a
 * paused project never competes with an upsell and the owner gets one clear next step:
 * disabled → critical rates → unverified email → elevated rates → branding upsell.
 */
export function HomeNotice({project, securityMetrics, emailVerificationRequired, billingEnabled}: HomeNoticeProps) {
  if (!project) return null;

  const security = securityMetrics ? securityNotice(securityMetrics) : null;

  let notice: Notice | null = null;
  if (project.disabled) {
    notice = disabledNotice(project.disabledReason);
  } else if (security?.tone === 'critical') {
    notice = security;
  } else if (emailVerificationRequired) {
    notice = VERIFY_EMAIL_NOTICE;
  } else if (security) {
    notice = security;
  } else if (!project.subscription && billingEnabled) {
    notice = UPSELL_NOTICE;
  }

  if (!notice) return null;

  return <NoticeCard notice={notice} />;
}

function NoticeCard({notice}: {notice: Notice}) {
  const styles = TONE_STYLES[notice.tone];
  const Icon = notice.icon;

  return (
    <div
      role={notice.tone === 'neutral' ? 'status' : 'alert'}
      className={`flex flex-col gap-3 rounded-lg border px-6 py-4 shadow-sm sm:flex-row sm:items-center sm:gap-4 ${styles.container}`}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <div className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md ${styles.icon}`}>
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0 space-y-0.5">
          <p className="text-sm font-semibold text-neutral-900">{notice.title}</p>
          <p className={`text-sm ${styles.body}`}>{notice.body}</p>
          {notice.note && <p className={`text-xs ${styles.note}`}>{notice.note}</p>}
        </div>
      </div>
      <div className="flex-shrink-0 pl-11 sm:pl-0">{notice.action}</div>
    </div>
  );
}
