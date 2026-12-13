import type {SecurityLevel, SecurityStatus} from '@plunk/types';

import {formatPercent} from './format';

/**
 * How a project's sending stands. Read from what enforcement acts on, not from the rates alone: a
 * rate can pass a limit with too few bounces or complaints to count.
 */
export function sendingLevel(status: SecurityStatus): SecurityLevel {
  if (status.violations.length > 0) return 'critical';
  if (status.warnings.length > 0) return 'warning';
  return 'healthy';
}

export const formatBounceRate = (rate: number) => formatPercent(rate, 2);
/** Complaint limits sit in the hundredths of a percent, so these need the extra digit. */
export const formatComplaintRate = (rate: number) => formatPercent(rate, 3);
