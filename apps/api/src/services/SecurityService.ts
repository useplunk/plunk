
import type {ProjectSecurityMetrics, SecurityLevel, SecurityRateData, SecurityStatus} from '@plunk/types';
import {EmailSourceType, EmailStatus} from '@plunk/db';
import {ProjectDisabledEmail} from '@plunk/email';
import {SENDING_LIMITS} from '@plunk/shared';
import React from 'react';
import signale from 'signale';

import {prisma} from '../database/prisma.js';
import {redis} from '../database/redis.js';
import {
  askPhishingModel,
  confirmationEffort,
  type ContentCategory,
  contentFingerprint,
  isInstitutionalDomain,
  senderDomainOf,
} from '../utils/phishingModel.js';
import {Keys} from './keys.js';
import {MembershipService} from './MembershipService.js';
import {NtfyService} from './NtfyService.js';
import {ProjectStatusService} from './ProjectStatusService.js';
import {
  AUTO_PROJECT_DISABLE,
  DASHBOARD_URI,
  LANDING_URI,
  OPENROUTER_API_KEY,
  OPENROUTER_MODEL,
  OPENROUTER_REASONING_EFFORT,
  PHISHING_CONFIDENCE_THRESHOLD,
  PHISHING_CUMULATIVE_THRESHOLD,
  PHISHING_CUMULATIVE_WINDOW_MS,
  PHISHING_DETECTION_ENABLED,
  PHISHING_DETECTION_SAMPLE_RATE,
  PHISHING_NEW_PROJECT_SAMPLE_RATE,
} from '../app/constants.js';

/**
 * Security thresholds for bounce and complaint rates
 * These limits protect AWS SES reputation and prevent account suspension
 */
/** Content checks a new project gets per hour for content it has not sent before (see shouldCheckContent) */
const CONTENT_CHECK_FIRST_SIGHTING_BUDGET = 30;

const SECURITY_THRESHOLDS = {
  // Minimum emails required before enforcing rate-based limits (prevents false positives)
  MIN_EMAILS_FOR_ENFORCEMENT: SENDING_LIMITS.minEmails,

  // Bounce rate thresholds (hard bounces only)
  BOUNCE_7DAY_WARNING: SENDING_LIMITS.bounceRate.warning,
  BOUNCE_7DAY_CRITICAL: SENDING_LIMITS.bounceRate.critical,
  BOUNCE_ALLTIME_WARNING: 4,
  BOUNCE_ALLTIME_CRITICAL: 8,

  // Complaint rate thresholds (spam reports)
  COMPLAINT_7DAY_WARNING: SENDING_LIMITS.complaintRate.warning,
  COMPLAINT_7DAY_CRITICAL: SENDING_LIMITS.complaintRate.critical,
  COMPLAINT_ALLTIME_WARNING: 0.03,
  COMPLAINT_ALLTIME_CRITICAL: 0.12,

  // Minimum absolute counts (prevents small sample size false positives)
  // Both percentage AND absolute count must be exceeded to trigger rate-based checks
  MIN_BOUNCES_FOR_CRITICAL: 10,
  MIN_BOUNCES_FOR_WARNING: 5,
  MIN_COMPLAINTS_FOR_CRITICAL: 5,
  MIN_COMPLAINTS_FOR_WARNING: 3,

  // Absolute count ceilings, new projects only.
  // These trigger regardless of rate — catches new accounts blasting emails
  // before their bounce rate has caught up. Established projects rely on
  // rate-based checks only, since high absolute counts at high volume
  // (e.g. 100 bounces out of 10K) don't indicate abuse.
  //
  // Legitimate senders ramp up gradually; spammers blast immediately.
  NEW_PROJECT_AGE_DAYS: 30,
  NEW_PROJECT_BOUNCE_24H_CEILING_WARNING: 10,
  NEW_PROJECT_BOUNCE_24H_CEILING_CRITICAL: 25,
  NEW_PROJECT_BOUNCE_7DAY_CEILING_WARNING: 25,
  NEW_PROJECT_BOUNCE_7DAY_CEILING_CRITICAL: 50,
  NEW_PROJECT_COMPLAINT_24H_CEILING_WARNING: 3,
  NEW_PROJECT_COMPLAINT_24H_CEILING_CRITICAL: 7,
  NEW_PROJECT_COMPLAINT_7DAY_CEILING_WARNING: 10,
  NEW_PROJECT_COMPLAINT_7DAY_CEILING_CRITICAL: 20,
} as const;

async function trackPhishingDetection(projectId: string, fingerprint: string): Promise<void> {
  const now = Date.now();
  const key = `phishing:detections:${projectId}`;

  // The content fingerprint is the member, so a flagged template that is sampled again
  // (a campaign, a recurring alert) refreshes its timestamp instead of counting as new evidence.
  await redis.zadd(key, now, fingerprint);

  const cutoff = now - PHISHING_CUMULATIVE_WINDOW_MS;
  await redis.zremrangebyscore(key, '-inf', cutoff);

  // Set TTL to window duration to auto-cleanup old keys
  await redis.expire(key, Math.ceil(PHISHING_CUMULATIVE_WINDOW_MS / 1000));
}

async function getRecentPhishingCount(projectId: string): Promise<number> {
  const now = Date.now();
  const cutoff = now - PHISHING_CUMULATIVE_WINDOW_MS;
  const key = `phishing:detections:${projectId}`;

  const count = await redis.zcount(key, cutoff, '+inf');
  return count;
}

/**
 * Clear phishing detection history for a project (e.g., after disable)
 */
async function clearPhishingHistory(projectId: string): Promise<void> {
  const key = `phishing:detections:${projectId}`;
  await redis.del(key);
}

/**
 * The two things a reputation threshold can measure, and the two events that move them.
 */
type SecurityMetric = 'bounce' | 'complaint';

interface CounterTotals {
  sent: number;
  bounces: number;
  complaints: number;
}

/** The status as computed and cached. `criticalByMetric` stays in here: see getProjectSecurityMetrics. */
interface ComputedSecurityStatus extends SecurityStatus {
  // Which metrics have at least one critical violation: enforcement acts only on the metric the
  // triggering event moved.
  criticalByMetric: Record<SecurityMetric, boolean>;
}

export class SecurityService {
  private static readonly CACHE_TTL = 300; // 5 minutes

  public static async getSecurityStatus(projectId: string): Promise<ComputedSecurityStatus> {
    try {
      const cacheKey = Keys.Security.rates(projectId);
      const cached = await redis.get(cacheKey);

      if (cached) {
        return JSON.parse(cached);
      }

      const status = await this.calculateSecurityStatus(projectId);

      await redis.setex(cacheKey, this.CACHE_TTL, JSON.stringify(status));

      return status;
    } catch (error) {
      signale.error('[SECURITY] Failed to get security status:', error);
      // Return safe defaults on error
      return {
        projectId,
        isHealthy: true,
        shouldDisable: false,
        twentyFourHour: {
          total: 0,
          bounces: 0,
          complaints: 0,
          bounceRate: 0,
          complaintRate: 0,
        },
        sevenDay: {
          total: 0,
          bounces: 0,
          complaints: 0,
          bounceRate: 0,
          complaintRate: 0,
        },
        allTime: {
          total: 0,
          bounces: 0,
          complaints: 0,
          bounceRate: 0,
          complaintRate: 0,
        },
        isNewProject: false,
        violations: [],
        warnings: [],
        criticalByMetric: {bounce: false, complaint: false},
      };
    }
  }

  /**
   * Check security status after a new bounce or complaint, and auto-disable the project if
   * that event pushed its own metric past a critical threshold.
   *
   * Only violations of the `trigger` metric can disable. The complaint rate is complaints
   * over total sent, so a bounce cannot raise it (and every send only lowers it); the same
   * holds the other way round. A critical violation of the other metric was therefore
   * already there when its own last event arrived, and was judged then. Acting on it again
   * here would re-disable a project on its next bounce after a manual re-enable.
   */
  public static async checkAndEnforceSecurityLimits(projectId: string, trigger: SecurityMetric): Promise<void> {
    try {
      await this.invalidateCache(projectId);

      const status = await this.getSecurityStatus(projectId);
      const shouldDisable = status.criticalByMetric[trigger];

      if (shouldDisable && AUTO_PROJECT_DISABLE) {
        await this.disableProject(projectId, status);
      } else if (shouldDisable && !AUTO_PROJECT_DISABLE) {
        // Log critical violations but don't auto-disable (self-hosted mode)
        const project = await prisma.project.findUnique({
          where: {id: projectId},
          select: {name: true},
        });

        if (project) {
          signale.error(
            `[SECURITY] Project ${projectId} (${project.name}) has CRITICAL security violations but auto-disable is turned off:`,
            status.violations,
          );
          signale.info(
            `[SECURITY] 24-hour stats: ${status.twentyFourHour.bounces} bounces, ${status.twentyFourHour.complaints} complaints out of ${status.twentyFourHour.total} emails`,
          );
          signale.info(
            `[SECURITY] 7-day stats: ${status.sevenDay.bounces} bounces, ${status.sevenDay.complaints} complaints out of ${status.sevenDay.total} emails`,
          );
          signale.info(
            `[SECURITY] All-time stats: ${status.allTime.bounces} bounces, ${status.allTime.complaints} complaints out of ${status.allTime.total} emails`,
          );
          if (status.isNewProject) {
            signale.info(
              `[SECURITY] Project is under ${SECURITY_THRESHOLDS.NEW_PROJECT_AGE_DAYS} days old — stricter ceilings apply`,
            );
          }

          await NtfyService.notifySecurityWarning(project.name, projectId, status.violations);
        }
      } else if (status.shouldDisable) {
        // Critical, but only on the metric this event did not move: already judged, not re-enforced.
        signale.warn(
          `[SECURITY] Project ${projectId} has critical violations unrelated to this ${trigger}; not enforcing:`,
          status.violations,
        );
      } else if (status.warnings.length > 0) {
        signale.warn(`[SECURITY] Project ${projectId} has security warnings:`, status.warnings);

        const project = await prisma.project.findUnique({
          where: {id: projectId},
          select: {name: true},
        });

        if (project) {
          await NtfyService.notifySecurityWarning(project.name, projectId, status.warnings);
        }
      }
    } catch (error) {
      // Log error but don't throw - we don't want security checks to break the webhook
      signale.error(`[SECURITY] Failed to check security limits for project ${projectId}:`, error);
    }
  }

  /**
   * Invalidate cached security data for a project
   * Should be called after bounce/complaint events
   */
  public static async invalidateCache(projectId: string): Promise<void> {
    try {
      const cacheKey = Keys.Security.rates(projectId);
      await redis.del(cacheKey);
    } catch (error) {
      signale.error(`[SECURITY] Failed to invalidate cache for project ${projectId}:`, error);
    }
  }

  /**
   * Get a project's security metrics (for dashboard display)
   * Does NOT expose internal thresholds — only computed health levels
   */
  public static async getProjectSecurityMetrics(projectId: string): Promise<ProjectSecurityMetrics> {
    const [status, project] = await Promise.all([
      this.getSecurityStatus(projectId),
      prisma.project.findUnique({
        where: {id: projectId},
        select: {disabled: true},
      }),
    ]);

    // Strip internal details from the client-facing response:
    // - Replace detailed violation/warning messages (they contain exact thresholds)
    // - Remove 24-hour data and new project flag (reveals enforcement windows)
    // - Drop the internal per-metric enforcement flags
    const {criticalByMetric: _criticalByMetric, ...publicStatus} = status;
    const sanitizedStatus: SecurityStatus = {
      ...publicStatus,
      twentyFourHour: {total: 0, bounces: 0, complaints: 0, bounceRate: 0, complaintRate: 0},
      isNewProject: false,
      violations: status.violations.map(() => 'Security threshold exceeded'),
      warnings: status.warnings.map(() => 'Approaching security threshold'),
    };

    return {
      status: sanitizedStatus,
      levels: {
        bounce7Day: this.computeLevel(
          status.sevenDay.bounceRate,
          SECURITY_THRESHOLDS.BOUNCE_7DAY_WARNING,
          SECURITY_THRESHOLDS.BOUNCE_7DAY_CRITICAL,
        ),
        bounceAllTime: this.computeLevel(
          status.allTime.bounceRate,
          SECURITY_THRESHOLDS.BOUNCE_ALLTIME_WARNING,
          SECURITY_THRESHOLDS.BOUNCE_ALLTIME_CRITICAL,
        ),
        complaint7Day: this.computeLevel(
          status.sevenDay.complaintRate,
          SECURITY_THRESHOLDS.COMPLAINT_7DAY_WARNING,
          SECURITY_THRESHOLDS.COMPLAINT_7DAY_CRITICAL,
        ),
        complaintAllTime: this.computeLevel(
          status.allTime.complaintRate,
          SECURITY_THRESHOLDS.COMPLAINT_ALLTIME_WARNING,
          SECURITY_THRESHOLDS.COMPLAINT_ALLTIME_CRITICAL,
        ),
      },
      isDisabled: project?.disabled ?? false,
    };
  }

  private static computeLevel(
    value: number,
    warningThreshold: number,
    criticalThreshold: number,
  ): 'healthy' | 'warning' | 'critical' {
    if (value >= criticalThreshold) return 'critical';
    if (value >= warningThreshold) return 'warning';
    return 'healthy';
  }

  /**
   * Count a sent email towards the project's deletion-proof counters.
   *
   * Never throws: the message is already with SES, and failing here would retry the job
   * and send it again. A lost increment only means the row counts decide.
   */
  public static async recordSent(projectId: string): Promise<void> {
    try {
      await this.incrementCounter(projectId, 'sent');
    } catch (error) {
      signale.warn(`[SECURITY] Failed to record send for project ${projectId}:`, error);
    }
  }

  /**
   * Count a bounce or complaint towards the project's deletion-proof counters, once per SES
   * message: SNS redelivers notifications, and the email row that would normally dedupe
   * them may already be deleted.
   *
   * Returns whether this call counted it. On a Redis failure it answers true, so the caller
   * still runs enforcement rather than skipping it.
   */
  public static async recordSuppression(projectId: string, metric: SecurityMetric, messageId: string): Promise<boolean> {
    try {
      const claimed = await redis.set(
        Keys.Security.suppressionCounted(messageId, metric),
        '1',
        'EX',
        this.COUNTER_TTL_SECONDS,
        'NX',
      );

      if (claimed !== 'OK') {
        return false;
      }

      await this.incrementCounter(projectId, metric === 'bounce' ? 'bounces' : 'complaints');
      return true;
    } catch (error) {
      signale.warn(`[SECURITY] Failed to record ${metric} for project ${projectId}:`, error);
      return true;
    }
  }

  /** Hourly buckets for the 7-day window, kept a day longer so the oldest one is still there. */
  private static readonly COUNTER_TTL_SECONDS = 8 * 24 * 60 * 60;
  private static readonly COUNTER_FIELDS = ['sent', 'bounces', 'complaints'] as const;

  private static async incrementCounter(
    projectId: string,
    field: (typeof SecurityService.COUNTER_FIELDS)[number],
  ): Promise<void> {
    const key = Keys.Security.counters(projectId, Math.floor(Date.now() / 3_600_000));
    await redis.multi().hincrby(key, field, 1).expire(key, this.COUNTER_TTL_SECONDS).exec();
  }

  /**
   * Sum the hourly counters over the last 24 hours and the last 7 days. One pipelined
   * round trip of 168 HMGETs, and only on a cache miss of the security status.
   *
   * Answers zeros on a Redis failure, which leaves the row counts in charge.
   */
  private static async readCounters(projectId: string): Promise<{last24h: CounterTotals; last7d: CounterTotals}> {
    const last24h: CounterTotals = {sent: 0, bounces: 0, complaints: 0};
    const last7d: CounterTotals = {sent: 0, bounces: 0, complaints: 0};

    try {
      const currentHour = Math.floor(Date.now() / 3_600_000);
      const pipeline = redis.pipeline();
      for (let i = 0; i < 7 * 24; i++) {
        pipeline.hmget(Keys.Security.counters(projectId, currentHour - i), ...this.COUNTER_FIELDS);
      }
      const results = (await pipeline.exec()) ?? [];

      results.forEach(([error, values], i) => {
        if (error) {
          return;
        }
        const [sent = 0, bounces = 0, complaints = 0] = (values as (string | null)[]).map(v => Number(v ?? 0));
        last7d.sent += sent;
        last7d.bounces += bounces;
        last7d.complaints += complaints;
        if (i < 24) {
          last24h.sent += sent;
          last24h.bounces += bounces;
          last24h.complaints += complaints;
        }
      });
    } catch (error) {
      signale.warn(`[SECURITY] Failed to read counters for project ${projectId}:`, error);
      return {last24h: {sent: 0, bounces: 0, complaints: 0}, last7d: {sent: 0, bounces: 0, complaints: 0}};
    }

    return {last24h, last7d};
  }

  /**
   * Take each figure as the larger of the row count and the counter. Per field rather than
   * per window: rows written before the counters existed only show up on the row side, and
   * deleted rows only on the counter side.
   */
  private static withCounterFloor(rows: SecurityRateData, counters: CounterTotals): SecurityRateData {
    const total = Math.max(rows.total, counters.sent);
    const bounces = Math.max(rows.bounces, counters.bounces);
    const complaints = Math.max(rows.complaints, counters.complaints);

    return {
      total,
      bounces,
      complaints,
      bounceRate: total > 0 ? (bounces / total) * 100 : 0,
      complaintRate: total > 0 ? (complaints / total) * 100 : 0,
    };
  }

  private static async calculateRates(projectId: string, startDate?: Date): Promise<SecurityRateData> {
    const where = {
      projectId,
      // Mail to the SES mailbox simulator is excluded from both sides of every rate: it
      // never leaves AWS, and AWS itself keeps it out of bounce rates, complaint rates,
      // sending quotas and reputation metrics. Counting a deliberate
      // `bounce@simulator.amazonses.com` test here would let a sender rehearsing their
      // bounce handling warn or auto-disable their own project. Excluding it from the
      // denominator as well as the numerator is the part that is easy to miss: dropping
      // only the bounces would leave the test sends inflating the denominator and quietly
      // understating the real bounce rate.
      //
      // Nothing else changes for these emails -- the webhook fires, the activity feed
      // shows the bounce, the contact is still suppressed.
      simulated: false,
      // Received (INBOUND) emails are stored in the same table but were not sent by the project:
      // they never bounce or draw complaints, so counting them would dilute both rates.
      sourceType: {not: EmailSourceType.INBOUND},
      // A scheduled email has not been sent and a cancelled one never will be. Counting them
      // would let a sender dilute a real bounce rate by scheduling mail it then cancels.
      status: {notIn: [EmailStatus.SCHEDULED, EmailStatus.CANCELLED]},
      ...(startDate && {
        createdAt: {
          gte: startDate,
        },
      }),
    };

    const [total, bounces, complaints] = await Promise.all([
      prisma.email.count({where}),
      prisma.email.count({
        where: {
          ...where,
          bouncedAt: {not: null},
        },
      }),
      prisma.email.count({
        where: {
          ...where,
          complainedAt: {not: null},
        },
      }),
    ]);

    const bounceRate = total > 0 ? (bounces / total) * 100 : 0;
    const complaintRate = total > 0 ? (complaints / total) * 100 : 0;

    return {
      total,
      bounces,
      complaints,
      bounceRate,
      complaintRate,
    };
  }

  /**
   * Whether the project is younger than NEW_PROJECT_AGE_DAYS. Abusers sign up and send
   * straight away, so new projects get the strict rules; an unknown project counts as established.
   */
  private static isNewProject(createdAt: Date | null, now = new Date()): boolean {
    if (!createdAt) {
      return false;
    }
    return (now.getTime() - createdAt.getTime()) / (1000 * 60 * 60 * 24) < SECURITY_THRESHOLDS.NEW_PROJECT_AGE_DAYS;
  }

  /**
   * Calculate security status without caching
   */
  private static async calculateSecurityStatus(projectId: string): Promise<ComputedSecurityStatus> {
    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const project = await prisma.project.findUnique({
      where: {id: projectId},
      select: {createdAt: true},
    });
    const isNewProject = this.isNewProject(project?.createdAt ?? null, now);

    const [rows24h, rows7d, rowsAllTime, counters] = await Promise.all([
      this.calculateRates(projectId, oneDayAgo),
      this.calculateRates(projectId, sevenDaysAgo),
      this.calculateRates(projectId),
      this.readCounters(projectId),
    ]);

    // Row counts drop when emails are deleted; the counters are a floor under them.
    const twentyFourHour = this.withCounterFloor(rows24h, counters.last24h);
    const sevenDay = this.withCounterFloor(rows7d, counters.last7d);
    const allTime = this.withCounterFloor(rowsAllTime, counters.last7d);

    const violations: string[] = [];
    const warnings: string[] = [];
    const criticalByMetric: Record<SecurityMetric, boolean> = {bounce: false, complaint: false};

    // Absolute count ceilings: new projects only, regardless of rate (see SECURITY_THRESHOLDS)
    if (isNewProject) {
      if (twentyFourHour.bounces >= SECURITY_THRESHOLDS.NEW_PROJECT_BOUNCE_24H_CEILING_CRITICAL) {
        violations.push(
          `24-hour bounce count (new project) (${twentyFourHour.bounces} bounces) exceeds critical ceiling (${SECURITY_THRESHOLDS.NEW_PROJECT_BOUNCE_24H_CEILING_CRITICAL})`,
        );
        criticalByMetric.bounce = true;
      } else if (twentyFourHour.bounces >= SECURITY_THRESHOLDS.NEW_PROJECT_BOUNCE_24H_CEILING_WARNING) {
        warnings.push(
          `24-hour bounce count (new project) (${twentyFourHour.bounces} bounces) exceeds warning ceiling (${SECURITY_THRESHOLDS.NEW_PROJECT_BOUNCE_24H_CEILING_WARNING})`,
        );
      }

      if (sevenDay.bounces >= SECURITY_THRESHOLDS.NEW_PROJECT_BOUNCE_7DAY_CEILING_CRITICAL) {
        violations.push(
          `7-day bounce count (new project) (${sevenDay.bounces} bounces) exceeds critical ceiling (${SECURITY_THRESHOLDS.NEW_PROJECT_BOUNCE_7DAY_CEILING_CRITICAL})`,
        );
        criticalByMetric.bounce = true;
      } else if (sevenDay.bounces >= SECURITY_THRESHOLDS.NEW_PROJECT_BOUNCE_7DAY_CEILING_WARNING) {
        warnings.push(
          `7-day bounce count (new project) (${sevenDay.bounces} bounces) exceeds warning ceiling (${SECURITY_THRESHOLDS.NEW_PROJECT_BOUNCE_7DAY_CEILING_WARNING})`,
        );
      }

      if (twentyFourHour.complaints >= SECURITY_THRESHOLDS.NEW_PROJECT_COMPLAINT_24H_CEILING_CRITICAL) {
        violations.push(
          `24-hour complaint count (new project) (${twentyFourHour.complaints} complaints) exceeds critical ceiling (${SECURITY_THRESHOLDS.NEW_PROJECT_COMPLAINT_24H_CEILING_CRITICAL})`,
        );
        criticalByMetric.complaint = true;
      } else if (twentyFourHour.complaints >= SECURITY_THRESHOLDS.NEW_PROJECT_COMPLAINT_24H_CEILING_WARNING) {
        warnings.push(
          `24-hour complaint count (new project) (${twentyFourHour.complaints} complaints) exceeds warning ceiling (${SECURITY_THRESHOLDS.NEW_PROJECT_COMPLAINT_24H_CEILING_WARNING})`,
        );
      }

      if (sevenDay.complaints >= SECURITY_THRESHOLDS.NEW_PROJECT_COMPLAINT_7DAY_CEILING_CRITICAL) {
        violations.push(
          `7-day complaint count (new project) (${sevenDay.complaints} complaints) exceeds critical ceiling (${SECURITY_THRESHOLDS.NEW_PROJECT_COMPLAINT_7DAY_CEILING_CRITICAL})`,
        );
        criticalByMetric.complaint = true;
      } else if (sevenDay.complaints >= SECURITY_THRESHOLDS.NEW_PROJECT_COMPLAINT_7DAY_CEILING_WARNING) {
        warnings.push(
          `7-day complaint count (new project) (${sevenDay.complaints} complaints) exceeds warning ceiling (${SECURITY_THRESHOLDS.NEW_PROJECT_COMPLAINT_7DAY_CEILING_WARNING})`,
        );
      }
    }

    // Rate-based checks, enforced only past a minimum volume
    const hasMinimumVolumeAllTime = allTime.total >= SECURITY_THRESHOLDS.MIN_EMAILS_FOR_ENFORCEMENT;
    const hasMinimumVolume7Day = sevenDay.total >= SECURITY_THRESHOLDS.MIN_EMAILS_FOR_ENFORCEMENT;

    if (hasMinimumVolume7Day) {
      if (
        sevenDay.bounceRate >= SECURITY_THRESHOLDS.BOUNCE_7DAY_CRITICAL &&
        sevenDay.bounces >= SECURITY_THRESHOLDS.MIN_BOUNCES_FOR_CRITICAL
      ) {
        violations.push(
          `7-day bounce rate (${sevenDay.bounceRate.toFixed(2)}%, ${sevenDay.bounces} bounces) exceeds critical threshold (${SECURITY_THRESHOLDS.BOUNCE_7DAY_CRITICAL}%, ${SECURITY_THRESHOLDS.MIN_BOUNCES_FOR_CRITICAL} minimum)`,
        );
        criticalByMetric.bounce = true;
      } else if (
        sevenDay.bounceRate >= SECURITY_THRESHOLDS.BOUNCE_7DAY_WARNING &&
        sevenDay.bounces >= SECURITY_THRESHOLDS.MIN_BOUNCES_FOR_WARNING
      ) {
        warnings.push(
          `7-day bounce rate (${sevenDay.bounceRate.toFixed(2)}%, ${sevenDay.bounces} bounces) exceeds warning threshold (${SECURITY_THRESHOLDS.BOUNCE_7DAY_WARNING}%, ${SECURITY_THRESHOLDS.MIN_BOUNCES_FOR_WARNING} minimum)`,
        );
      }
    }

    if (hasMinimumVolume7Day) {
      if (
        sevenDay.complaintRate >= SECURITY_THRESHOLDS.COMPLAINT_7DAY_CRITICAL &&
        sevenDay.complaints >= SECURITY_THRESHOLDS.MIN_COMPLAINTS_FOR_CRITICAL
      ) {
        violations.push(
          `7-day complaint rate (${sevenDay.complaintRate.toFixed(3)}%, ${sevenDay.complaints} complaints) exceeds critical threshold (${SECURITY_THRESHOLDS.COMPLAINT_7DAY_CRITICAL}%, ${SECURITY_THRESHOLDS.MIN_COMPLAINTS_FOR_CRITICAL} minimum)`,
        );
        criticalByMetric.complaint = true;
      } else if (
        sevenDay.complaintRate >= SECURITY_THRESHOLDS.COMPLAINT_7DAY_WARNING &&
        sevenDay.complaints >= SECURITY_THRESHOLDS.MIN_COMPLAINTS_FOR_WARNING
      ) {
        warnings.push(
          `7-day complaint rate (${sevenDay.complaintRate.toFixed(3)}%, ${sevenDay.complaints} complaints) exceeds warning threshold (${SECURITY_THRESHOLDS.COMPLAINT_7DAY_WARNING}%, ${SECURITY_THRESHOLDS.MIN_COMPLAINTS_FOR_WARNING} minimum)`,
        );
      }
    }

    if (hasMinimumVolumeAllTime) {
      if (
        allTime.bounceRate >= SECURITY_THRESHOLDS.BOUNCE_ALLTIME_CRITICAL &&
        allTime.bounces >= SECURITY_THRESHOLDS.MIN_BOUNCES_FOR_CRITICAL
      ) {
        violations.push(
          `All-time bounce rate (${allTime.bounceRate.toFixed(2)}%, ${allTime.bounces} bounces) exceeds critical threshold (${SECURITY_THRESHOLDS.BOUNCE_ALLTIME_CRITICAL}%, ${SECURITY_THRESHOLDS.MIN_BOUNCES_FOR_CRITICAL} minimum)`,
        );
        criticalByMetric.bounce = true;
      } else if (
        allTime.bounceRate >= SECURITY_THRESHOLDS.BOUNCE_ALLTIME_WARNING &&
        allTime.bounces >= SECURITY_THRESHOLDS.MIN_BOUNCES_FOR_WARNING
      ) {
        warnings.push(
          `All-time bounce rate (${allTime.bounceRate.toFixed(2)}%, ${allTime.bounces} bounces) exceeds warning threshold (${SECURITY_THRESHOLDS.BOUNCE_ALLTIME_WARNING}%, ${SECURITY_THRESHOLDS.MIN_BOUNCES_FOR_WARNING} minimum)`,
        );
      }

      if (
        allTime.complaintRate >= SECURITY_THRESHOLDS.COMPLAINT_ALLTIME_CRITICAL &&
        allTime.complaints >= SECURITY_THRESHOLDS.MIN_COMPLAINTS_FOR_CRITICAL
      ) {
        violations.push(
          `All-time complaint rate (${allTime.complaintRate.toFixed(3)}%, ${allTime.complaints} complaints) exceeds critical threshold (${SECURITY_THRESHOLDS.COMPLAINT_ALLTIME_CRITICAL}%, ${SECURITY_THRESHOLDS.MIN_COMPLAINTS_FOR_CRITICAL} minimum)`,
        );
        criticalByMetric.complaint = true;
      } else if (
        allTime.complaintRate >= SECURITY_THRESHOLDS.COMPLAINT_ALLTIME_WARNING &&
        allTime.complaints >= SECURITY_THRESHOLDS.MIN_COMPLAINTS_FOR_WARNING
      ) {
        warnings.push(
          `All-time complaint rate (${allTime.complaintRate.toFixed(3)}%, ${allTime.complaints} complaints) exceeds warning threshold (${SECURITY_THRESHOLDS.COMPLAINT_ALLTIME_WARNING}%, ${SECURITY_THRESHOLDS.MIN_COMPLAINTS_FOR_WARNING} minimum)`,
        );
      }
    }

    return {
      projectId,
      isHealthy: violations.length === 0,
      shouldDisable: violations.length > 0,
      twentyFourHour,
      sevenDay,
      allTime,
      isNewProject,
      violations,
      warnings,
      criticalByMetric,
    };
  }

  private static async disableProject(projectId: string, status: ComputedSecurityStatus): Promise<void> {
    try {
      if ((await ProjectStatusService.pause(projectId, 'EMAIL_REPUTATION')) !== 'paused') {
        return;
      }

      const project = await prisma.project.findUniqueOrThrow({where: {id: projectId}, select: {name: true}});

      signale.error(
        `[SECURITY] Project ${projectId} (${project.name}) has been automatically disabled due to security violations:`,
        status.violations,
      );
      signale.info(
        `[SECURITY] 7-day stats: ${status.sevenDay.bounces} bounces, ${status.sevenDay.complaints} complaints out of ${status.sevenDay.total} emails`,
      );

      await NtfyService.notifyProjectDisabledForSecurity(project.name, projectId, status.violations);

      const metrics = (Object.keys(status.criticalByMetric) as SecurityMetric[]).filter(
        m => status.criticalByMetric[m],
      );
      // Bounce/complaint rates are visible in the dashboard, so the email names them.
      // Thresholds and the new-project 24h window stay internal.
      await MembershipService.emailMembers(
        projectId,
        'Project Disabled',
        React.createElement(ProjectDisabledEmail, {
          projectName: project.name,
          projectId,
          reason: 'reputation',
          metrics: metrics.length > 0 ? metrics : ['bounce', 'complaint'],
          sevenDay: status.sevenDay,
          allTime: status.allTime,
          dashboardUrl: DASHBOARD_URI,
          landingUrl: LANDING_URI,
        }),
      );
    } catch (error) {
      signale.error(`[SECURITY] Failed to disable project ${projectId}:`, error);
    }
  }

  /**
   * Decides whether this email is checked by the model. New projects, where nearly all abuse
   * comes from, get the first email of every new kind of content checked before it goes out,
   * so a project that sends test emails and then switches to spam is checked at the switch.
   * Everything else is sampled, far more often for new projects than for established ones.
   */
  private static async shouldCheckContent(
    projectId: string,
    isNew: boolean,
    fingerprint: string,
  ): Promise<'first' | 'sampled' | null> {
    if (isNew) {
      const seenKey = `content-check:seen:${projectId}:${fingerprint}`;
      if (!(await redis.exists(seenKey))) {
        // Caps first-sighting checks per project and hour, so personalised subjects or an abuser
        // rotating content cannot run up the model bill; past the cap, sampling still applies
        const budgetKey = `content-check:first-budget:${projectId}:${Math.floor(Date.now() / 3_600_000)}`;
        const used = await redis.incr(budgetKey);
        if (used === 1) {
          await redis.expire(budgetKey, 3600);
        }
        const ttlSeconds = SECURITY_THRESHOLDS.NEW_PROJECT_AGE_DAYS * 24 * 60 * 60;
        if (used <= CONTENT_CHECK_FIRST_SIGHTING_BUDGET && (await redis.set(seenKey, '1', 'EX', ttlSeconds, 'NX'))) {
          return 'first';
        }
      }
    }

    const sampleRate = isNew ? PHISHING_NEW_PROJECT_SAMPLE_RATE : PHISHING_DETECTION_SAMPLE_RATE;
    return Math.random() < sampleRate ? 'sampled' : null;
  }

  /**
   * Check an email for phishing and cold outreach with an LLM, before it is sent.
   * Never throws: a failed check lets the email through rather than blocking legitimate mail.
   */
  public static async checkEmailContent(email: {
    project: {id: string; name: string; createdAt: Date};
    fromEmail: string;
    recipientEmail: string;
    /** The subject as stored, before personalisation: identifies the kind of email */
    templateSubject: string;
    subject: string;
    html: string;
  }): Promise<{category: ContentCategory; confidence: number; shouldDisable: boolean; finding: string}> {
    const safeResponse = {category: 'legitimate' as const, confidence: 0, shouldDisable: false, finding: ''};
    const {project, fromEmail, recipientEmail, subject, html} = email;
    const projectId = project.id;

    try {
      if (!PHISHING_DETECTION_ENABLED) {
        return safeResponse;
      }

      const isNew = this.isNewProject(project.createdAt);
      const fingerprint = contentFingerprint(email.templateSubject, html);
      const checkReason = await this.shouldCheckContent(projectId, isNew, fingerprint);
      if (!checkReason) {
        return safeResponse;
      }

      signale.info(`[PHISHING] Checking email for project ${projectId} (${checkReason})`);

      const senderDomain = senderDomainOf(fromEmail);

      // Check whether this domain is verified by the project. A verified
      // domain means the sender proved DNS/DKIM control — strong evidence of
      // legitimacy, especially for institutional TLDs like .gov, .edu, .mil.
      const verifiedDomain = await prisma.domain.findFirst({
        where: {projectId, domain: senderDomain, verified: true},
        select: {domain: true},
      });
      const isDomainVerified = verifiedDomain !== null;

      // Skip the LLM check entirely when the sender is a verified institutional
      // domain (e.g. a .gov customer). These TLDs are gated by registries that
      // verify the real-world entity, and DKIM verification proves the project
      // controls the domain — together they make phishing effectively
      // impossible from this sender. Avoids paying for an LLM call that
      // sometimes false-positives on official government communications.
      if (isDomainVerified && isInstitutionalDomain(senderDomain)) {
        signale.info(
          `[PHISHING] Skipping check for project ${projectId} — verified institutional domain (${senderDomain})`,
        );
        return safeResponse;
      }

      const projectAgeDays = Math.floor((Date.now() - project.createdAt.getTime()) / (1000 * 60 * 60 * 24));
      const {verdict, finishReason} = await askPhishingModel(
        {projectName: project.name, projectAgeDays, fromEmail, isDomainVerified, recipientEmail, subject, html},
        {apiKey: OPENROUTER_API_KEY, model: OPENROUTER_MODEL, reasoningEffort: OPENROUTER_REASONING_EFFORT},
      );
      if (!verdict) {
        // Usually a reply cut off by max_tokens or a model ignoring the JSON format. Logged as a
        // warning because the email goes out unchecked, which a model change can make routine.
        signale.warn(
          `[PHISHING] No usable verdict from ${OPENROUTER_MODEL} for project ${projectId} (finish_reason: ${finishReason ?? 'none'}), email not checked`,
        );
        return safeResponse;
      }

      const {category, confidence, reason} = verdict;

      if (category === 'legitimate') {
        signale.success(`[PHISHING] Passed content check for project: ${projectId}`);
        return safeResponse;
      }

      signale.warn(
        `[PHISHING] Detected ${category} for project ${projectId} - Confidence: ${confidence}% - Reason: ${reason}`,
      );

      await trackPhishingDetection(projectId, fingerprint);
      const recentCount = await getRecentPhishingCount(projectId);
      signale.info(
        `[PHISHING] Project ${projectId} has ${recentCount} distinct detection(s) in the last ${PHISHING_CUMULATIVE_WINDOW_MS / 1000 / 60} minutes`,
      );

      const finding = `${category} per ${OPENROUTER_MODEL}, ${confidence}% confident, subject "${subject}": ${reason}`;
      const meetsConfidenceThreshold = confidence >= PHISHING_CONFIDENCE_THRESHOLD;
      const meetsCumulativeThreshold = recentCount >= PHISHING_CUMULATIVE_THRESHOLD;

      if (!meetsConfidenceThreshold && !meetsCumulativeThreshold) {
        return {category, confidence, shouldDisable: false, finding};
      }

      // Second opinion before acting: the same email, asked again with a little more reasoning.
      // A verdict that only comes up now and then on a legitimate template rarely comes up twice.
      const {verdict: confirmation} = await askPhishingModel(
        {projectName: project.name, projectAgeDays, fromEmail, isDomainVerified, recipientEmail, subject, html},
        {
          apiKey: OPENROUTER_API_KEY,
          model: OPENROUTER_MODEL,
          reasoningEffort: confirmationEffort(OPENROUTER_REASONING_EFFORT),
        },
      );
      // The cumulative rule acts on verdicts below the confidence threshold, so it needs only agreement
      const confirmed =
        confirmation !== null &&
        confirmation.category !== 'legitimate' &&
        (confirmation.confidence >= PHISHING_CONFIDENCE_THRESHOLD || meetsCumulativeThreshold);
      if (!confirmed) {
        signale.warn(
          `[PHISHING] Second opinion did not confirm ${category} for project ${projectId} (${confirmation ? `${confirmation.category} ${confirmation.confidence}%` : 'no verdict'}) - not acting`,
        );
        return {category, confidence, shouldDisable: false, finding};
      }

      // The model's verdict alone never takes down an established project: a misread template or
      // a model swap would disable real customers. Those go to a person instead. Abusive projects
      // are nearly always new; established ones that turn bad also trip the bounce/complaint checks.
      if (!isNew) {
        signale.warn(`[PHISHING] Project ${projectId} is established - flagged for review instead of disabled`);

        // One alert per project per window, so a flagged campaign doesn't page for every sample
        const reviewKey = `phishing:review:${projectId}`;
        const windowSeconds = Math.ceil(PHISHING_CUMULATIVE_WINDOW_MS / 1000);
        if (await redis.set(reviewKey, '1', 'EX', windowSeconds, 'NX')) {
          await NtfyService.notifyPhishingReview(project.name, projectId, finding);
        }

        return {category, confidence, shouldDisable: false, finding};
      }

      if (meetsConfidenceThreshold) {
        signale.error(
          `[PHISHING] High confidence ${category} detected (${confidence}% >= ${PHISHING_CONFIDENCE_THRESHOLD}%) - will disable project ${projectId}`,
        );
      }
      if (meetsCumulativeThreshold) {
        signale.error(
          `[PHISHING] Cumulative threshold reached (${recentCount} >= ${PHISHING_CUMULATIVE_THRESHOLD} detections) - will disable project ${projectId}`,
        );
      }

      await clearPhishingHistory(projectId);

      return {category, confidence, shouldDisable: true, finding};
    } catch (error) {
      // Log error but don't throw - we don't want content checks to break email sending
      // Better to let an abusive email through than to break legitimate emails
      signale.error(`[PHISHING] Failed to check content for project ${projectId}:`, error);
      return safeResponse;
    }
  }

  /**
   * @param finding the model's verdict, for the internal alert only; the customer is not told how detection works
   */
  public static async disableProjectForPhishing(
    projectId: string,
    category: Exclude<ContentCategory, 'legitimate'>,
    finding: string,
  ): Promise<void> {
    try {
      const reason = category === 'cold_outreach' ? 'COLD_OUTREACH' : 'PHISHING_DETECTED';
      if ((await ProjectStatusService.pause(projectId, reason)) !== 'paused') {
        return;
      }

      const project = await prisma.project.findUniqueOrThrow({where: {id: projectId}, select: {name: true}});

      signale.error(`[PHISHING] Project ${projectId} (${project.name}) has been automatically disabled for ${category}`);

      await NtfyService.notifyProjectDisabledForSecurity(project.name, projectId, [`content check (${finding})`]);

      // Names the rule and offers a human review (Terms 5.3, DSA Art. 17), without saying how detection works
      await MembershipService.emailMembers(
        projectId,
        'Project Disabled',
        React.createElement(ProjectDisabledEmail, {
          projectName: project.name,
          projectId,
          reason: category,
          dashboardUrl: DASHBOARD_URI,
          landingUrl: LANDING_URI,
        }),
      );
    } catch (error) {
      signale.error(`[PHISHING] Failed to disable project ${projectId}:`, error);
    }
  }
}
