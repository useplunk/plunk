export interface SecurityRateData {
  total: number;
  bounces: number;
  complaints: number;
  bounceRate: number;
  complaintRate: number;
}

export interface SecurityStatus {
  projectId: string;
  isHealthy: boolean;
  shouldDisable: boolean;
  twentyFourHour: SecurityRateData;
  sevenDay: SecurityRateData;
  allTime: SecurityRateData;
  isNewProject: boolean;
  violations: string[];
  warnings: string[];
}

export type SecurityLevel = 'healthy' | 'warning' | 'critical';

export interface SecurityMetricLevels {
  bounce7Day: SecurityLevel;
  bounceAllTime: SecurityLevel;
  complaint7Day: SecurityLevel;
  complaintAllTime: SecurityLevel;
}

export interface ProjectSecurityMetrics {
  status: SecurityStatus;
  levels: SecurityMetricLevels;
  isDisabled: boolean;
}

/**
 * Why an email didn't arrive, grouped into causes a sender can act on. Derived from the SES
 * bounce subtype and the receiving server's SMTP response; see DeliverabilityService.
 */
export type DeliverabilityCause =
  | 'complaint'
  | 'authentication'
  | 'blocklisted'
  | 'rate_limited'
  | 'spam'
  | 'unreachable'
  | 'mailbox_full'
  | 'recipient_policy'
  | 'invalid_address'
  | 'suppressed'
  | 'other';

/** What produced the email: a campaign, a template (transactional or workflow), or a raw API send by subject. */
export interface DeliverabilitySource {
  type: 'campaign' | 'template' | 'subject';
  /** Campaign or template id; null for a subject, or for one deleted since. */
  id: string | null;
  name: string;
  count: number;
}

export interface DeliverabilityProvider {
  name: string;
  count: number;
}

export interface DeliverabilityIssue {
  cause: DeliverabilityCause;
  count: number;
  /** Largest first, at most three. */
  sources: DeliverabilitySource[];
  /** Largest first, at most four. */
  providers: DeliverabilityProvider[];
  /** The most common server response for this cause; null when the cause carries none (complaints). */
  example: string | null;
}

export interface DeliverabilityInsights {
  windowDays: number;
  /** Outbound emails created in the window, the denominator for each issue's share. */
  sent: number;
  issues: DeliverabilityIssue[];
  /** Subscribed contacts with repeated full-mailbox or unreachable-domain bounces in the window. */
  repeatSoftBounces: number;
}
