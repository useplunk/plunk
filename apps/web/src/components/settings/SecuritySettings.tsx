import {SENDING_LIMITS} from '@plunk/shared';
import type {SecurityLevel} from '@plunk/types';
import {cn} from '@plunk/ui';
import {Ban, CircleAlert, CircleCheck, TriangleAlert} from 'lucide-react';

import {formatCount} from '../../lib/format';
import {useProjectSecurity} from '../../lib/hooks/useProjectSecurity';
import {formatBounceRate, formatComplaintRate, sendingLevel} from '../../lib/sendingHealth';

import {DeliveryIssues} from './DeliveryIssues';
import {LEVEL_TEXT, LevelBar, SettingsPanel, type Verdict, VerdictHeader} from './SettingsPanel';

interface Limits {
  warning: number;
  critical: number;
}

const VERDICTS: Record<SecurityLevel | 'disabled', Verdict> = {
  healthy: {
    title: 'Sending is healthy',
    body: 'Bounces and spam reports are well under the limits.',
    icon: CircleCheck,
    tone: 'healthy',
  },
  warning: {
    title: 'Close to a limit',
    body: 'Fix the causes below before your next large send.',
    icon: TriangleAlert,
    tone: 'warning',
  },
  critical: {
    title: 'Over a limit',
    body: 'If the rate stays there, the project is disabled. Fix the causes below first.',
    icon: CircleAlert,
    tone: 'critical',
  },
  disabled: {
    title: 'Project disabled',
    body: 'This project can’t send email. Contact support to find out why.',
    icon: Ban,
    tone: 'critical',
  },
};

/** Settings → Security: a verdict, the two rates against their limits, then why emails didn't arrive. */
export function SecuritySettings({projectId}: {projectId: string}) {
  const {securityMetrics, isLoading} = useProjectSecurity(projectId);

  if (!securityMetrics) {
    return (
      <SettingsPanel>
        {isLoading ? (
          <VerdictHeader verdict={undefined} />
        ) : (
          <p className="px-6 py-5 text-sm text-neutral-500">
            Couldn’t load your sending health. Refresh the page to try again.
          </p>
        )}
      </SettingsPanel>
    );
  }

  const {status, levels, isDisabled} = securityMetrics;
  const overall = sendingLevel(status);

  // A rate can pass the disable limit with too few bounces or complaints to count (SecurityService's
  // MIN_* counts); then it's only a warning, and it shouldn't look worse than the verdict.
  const capped = (level: SecurityLevel): SecurityLevel =>
    level === 'critical' && overall !== 'critical' ? 'warning' : level;

  return (
    <SettingsPanel>
      <VerdictHeader verdict={VERDICTS[isDisabled ? 'disabled' : overall]} />

      <dl className="grid border-t border-neutral-200 sm:grid-cols-2">
        <Rate
          label="Bounce rate"
          limits={SENDING_LIMITS.bounceRate}
          format={formatBounceRate}
          rate={status.sevenDay.bounceRate}
          count={status.sevenDay.bounces}
          total={status.sevenDay.total}
          allTime={status.allTime.bounceRate}
          level={capped(levels.bounce7Day)}
        />
        <Rate
          label="Complaint rate"
          limits={SENDING_LIMITS.complaintRate}
          format={formatComplaintRate}
          rate={status.sevenDay.complaintRate}
          count={status.sevenDay.complaints}
          total={status.sevenDay.total}
          allTime={status.allTime.complaintRate}
          level={capped(levels.complaint7Day)}
        />
      </dl>

      <DeliveryIssues projectId={projectId} />
    </SettingsPanel>
  );
}

function Rate({
  label,
  limits,
  format,
  rate,
  count,
  total,
  allTime,
  level,
}: {
  label: string;
  limits: Limits;
  format: (rate: number) => string;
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
          {format(rate)}
        </span>
        <span className="mt-0.5 block text-xs text-neutral-500 tabular-nums">
          {formatCount(count)} of {formatCount(total)} emails in the last 7 days · all time {format(allTime)}
        </span>
        <RateMeter limits={limits} rate={rate} level={level} />
      </dd>
    </div>
  );
}

/**
 * A rate drawn against its two limits. The track runs to 1.25× the disable limit so both ticks
 * sit inside it; a rate past the end fills the track.
 */
function RateMeter({limits, rate, level}: {limits: Limits; rate: number; level: SecurityLevel}) {
  const {warning, critical} = limits;
  const max = critical * 1.25;
  const position = (value: number) => `${Math.min(100, (value / max) * 100)}%`;

  return (
    <div className="mt-4">
      <span className="sr-only">
        Warning at {warning}%, disabled at {critical}%.
      </span>
      <LevelBar percentage={(rate / max) * 100} level={level}>
        {[warning, critical].map(limit => (
          <span key={limit} className="absolute -top-1 -bottom-1 w-px bg-neutral-300" style={{left: position(limit)}} />
        ))}
      </LevelBar>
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
