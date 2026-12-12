import {Prisma} from '@plunk/db';
import type {
  DeliverabilityCause,
  DeliverabilityInsights,
  DeliverabilityIssue,
  DeliverabilitySource,
} from '@plunk/types';
import {EMAIL_EVENTS, SES_ACCOUNT_SUPPRESSION} from '@plunk/types';

import {prisma} from '../database/prisma.js';
import {redis, TEN_MINUTES_IN_SECONDS, wrapRedis} from '../database/redis.js';
import {ContactService} from './ContactService.js';
import {Keys} from './keys.js';

const WINDOW_DAYS = 30;

/** Newest bounce and complaint events read per project, so a very large sender stays bounded. */
const MAX_EVENTS = 100_000;

/** Bounces of an unreachable domain or a full mailbox, in the window, before a contact counts as repeating. */
const REPEAT_THRESHOLD = 3;

/** Causes that say the address itself keeps failing, so unsubscribing it loses nothing. */
const REPEATING_CAUSES: DeliverabilityCause[] = ['mailbox_full', 'unreachable'];

const BULK_UNSUBSCRIBE_BATCH = 1000;

/**
 * One rule of the classifier. Every field present must match; the first matching rule wins.
 * `phrases` are lowercase substrings of the receiving server's SMTP response. Substrings rather
 * than regular expressions: Postgres runs a long regex alternation about ten times slower than
 * the same words through LIKE, and a busy sender has tens of thousands of these to classify.
 */
interface CauseRule {
  cause: DeliverabilityCause;
  event?: typeof EMAIL_EVENTS.bounce | typeof EMAIL_EVENTS.complaint;
  bounceTypes?: string[];
  subTypes?: string[];
  phrases?: string[];
}

/**
 * Ordered most specific first. Built from the most common responses on the platform: SES labels
 * most of these "Transient General", and only the response text says what actually happened.
 * A response that "expired after 840 minutes" names the real failure inside it, which is why
 * rate limits and recipient policies are matched before the generic expiry.
 */
const CAUSE_RULES: CauseRule[] = [
  {cause: 'suppressed', subTypes: [SES_ACCOUNT_SUPPRESSION]},
  {cause: 'complaint', event: EMAIL_EVENTS.complaint},
  {
    cause: 'authentication',
    phrases: ['5.7.23', '5.7.25', '5.7.26', '5.7.27', '5.7.40', 'dmarc', 'spf', 'dkim', 'not aligned', 'unauthenticated'],
  },
  {
    cause: 'blocklisted',
    phrases: [
      'spamhaus',
      ' dbl',
      'uribl',
      'surbl',
      'blocklist',
      'blacklist',
      'block list',
      'black list',
      'blocked using',
      'listed at',
      'listed by',
      'listed in',
      'listed on',
      'poor reputation',
      'low reputation',
    ],
  },
  {
    cause: 'rate_limited',
    phrases: ['4.7.28', 'unusual rate', 'rate limit', 'rate-limit', 'ratelimit', 'too many messages', 'too many emails', 'too many connections', 'throttl'],
  },
  {cause: 'spam', subTypes: ['ContentRejected']},
  {cause: 'mailbox_full', subTypes: ['MailboxFull']},
  {cause: 'recipient_policy', subTypes: ['MessageTooLarge', 'AttachmentRejected']},
  {
    cause: 'spam',
    phrases: [
      'spam',
      'suspicious',
      'security polic',
      'virus',
      'malware',
      'phish',
      'junk',
      'content rejected',
      'content filter',
      'mfe:',
      'local policy',
    ],
  },
  {cause: 'invalid_address', bounceTypes: ['Permanent']},
  {
    cause: 'mailbox_full',
    phrases: ['5.2.2', 'quota', 'mailbox full', 'mailbox is full', 'inbox is out of', 'out of storage', 'insufficient storage', 'insufficient space', 'exceeded storage'],
  },
  {
    cause: 'recipient_policy',
    phrases: [
      'relay',
      'forwarding',
      'transport.rules',
      'organization policy',
      'policy restrictions',
      'prohibited',
      'unauthorized sender',
      'sender rejected',
      '5.1.0',
      '5.7.51',
      '5.7.129',
      '5.7.133',
      '5.7.193',
      '5.7.520',
      'hop count',
      'mail loop',
      'too large',
      'size limit',
      'attachment',
      'not permitted',
      'access denied',
      'external emails',
      'external senders',
      'not allowed to connect',
      'user rules',
      'manually blocked',
      'group member',
    ],
  },
  {
    cause: 'unreachable',
    phrases: [
      'message expired',
      '5.4.4',
      'invalid domain',
      'lookup dns',
      'unable to connect',
      'failed to establish',
      'connection timed out',
      'connection refused',
      'unknown mail server',
      'no mx',
      'host not found',
      'domain not found',
      '4.4.0',
      '4.4.1',
      '4.4.2',
    ],
  },
  {
    cause: 'invalid_address',
    phrases: [
      '5.1.1',
      'does not exist',
      "doesn't exist",
      'user not found',
      'unknown user',
      'no such user',
      'recipient not found',
      'mailbox unavailable',
      'mailbox not found',
      'mailbox disabled',
      'mailbox is disabled',
      'account disabled',
      'account is disabled',
      'is inactive',
      '5.2.1',
    ],
  },
];

/**
 * Where the complaint report, the response or the address says the mailbox lives, first match
 * wins. `likes` are LIKE patterns: over the address's domain they are matched whole, over the
 * reporter and the response they may sit anywhere.
 */
interface ProviderRule {
  name: string;
  field: 'reporter' | 'response' | 'domain';
  likes: string[];
}

const PROVIDER_RULES: ProviderRule[] = [
  {name: 'Yahoo', field: 'reporter', likes: ['yahoo']},
  {name: 'Microsoft', field: 'reporter', likes: ['jmrp', 'microsoft', 'hotmail', 'outlook']},
  {name: 'Seznam', field: 'reporter', likes: ['szn']},
  {name: 'Comcast', field: 'reporter', likes: ['xfinity', 'comcast']},
  {name: 'Google', field: 'response', likes: ['gsmtp', 'google.com', 'gmail']},
  {
    name: 'Microsoft',
    field: 'response',
    likes: ['outlook', 'namprd', 'exchangelabs', 'storedrv', 'aka.ms', 'hotmail', 'resolver.adr', 'transport.rules', '5.7.520'],
  },
  {name: 'Yahoo', field: 'response', likes: ['yahoo', 'aol.com']},
  {name: 'Mimecast', field: 'response', likes: ['mimecast']},
  {name: 'Proofpoint', field: 'response', likes: ['pphosted', 'proofpoint']},
  {name: 'Apple', field: 'response', likes: ['apple.com', 'icloud']},
  {name: 'GMX / Web.de', field: 'response', likes: ['gmx', 'web.de']},
  {name: 'Strato', field: 'response', likes: ['strato']},
  {name: 'Hostpoint', field: 'response', likes: ['hostpoint']},
  {name: 'Google', field: 'domain', likes: ['gmail.com', 'googlemail.com']},
  {name: 'Microsoft', field: 'domain', likes: ['outlook.%', 'hotmail.%', 'live.%', 'msn.com']},
  {name: 'Yahoo', field: 'domain', likes: ['yahoo.%', 'ymail.com', 'aol.%']},
  {name: 'Apple', field: 'domain', likes: ['icloud.com', 'me.com', 'mac.com']},
  {name: 'GMX / Web.de', field: 'domain', likes: ['gmx.%', 'web.de']},
];

const anywhere = (phrases: string[]) => phrases.map(phrase => `%${phrase}%`);

export function causeCase(): Prisma.Sql {
  const branches = CAUSE_RULES.map(rule => {
    const conditions: Prisma.Sql[] = [];
    if (rule.event) conditions.push(Prisma.sql`ev.name = ${rule.event}`);
    if (rule.bounceTypes) conditions.push(Prisma.sql`ev.bounce_type = ANY(${rule.bounceTypes})`);
    if (rule.subTypes) conditions.push(Prisma.sql`ev.sub_type = ANY(${rule.subTypes})`);
    if (rule.phrases) conditions.push(Prisma.sql`ev.response_lc LIKE ANY(${anywhere(rule.phrases)})`);
    return Prisma.sql`WHEN ${Prisma.join(conditions, ' AND ')} THEN ${rule.cause}`;
  });
  return Prisma.sql`CASE ${Prisma.join(branches, ' ')} ELSE 'other' END`;
}

export function providerCase(): Prisma.Sql {
  const branches = PROVIDER_RULES.map(rule => {
    if (rule.field === 'domain') {
      return Prisma.sql`WHEN lower(split_part(c.email, '@', 2)) LIKE ANY(${rule.likes}) THEN ${rule.name}`;
    }
    const column = rule.field === 'reporter' ? Prisma.sql`ev.reporter_lc` : Prisma.sql`ev.response_lc`;
    return Prisma.sql`WHEN ${column} LIKE ANY(${anywhere(rule.likes)}) THEN ${rule.name}`;
  });
  return Prisma.sql`CASE ${Prisma.join(branches, ' ')} ELSE 'Other' END`;
}

/**
 * The project's bounce and complaint events in the window, newest first and bounded, with the
 * fields the rules read pulled out of the JSON and lowercased once. The LIMIT also keeps Postgres
 * from folding these columns back into each rule, which would unpack the JSON per rule.
 */
function recentEvents(projectId: string, since: Date): Prisma.Sql {
  return Prisma.sql`
    SELECT
      ev.name,
      ev."contactId",
      ev.data->>'diagnosticCode' AS response,
      lower(coalesce(ev.data->>'diagnosticCode', '')) AS response_lc,
      coalesce(ev.data->>'bounceSubType', ev.data->>'complaintSubType', '') AS sub_type,
      coalesce(ev.data->>'bounceType', '') AS bounce_type,
      lower(coalesce(ev.data->>'userAgent', '')) AS reporter_lc,
      ev.data->>'campaignId' AS campaign_id,
      ev.data->>'templateId' AS template_id,
      ev.data->>'subject' AS subject
    FROM events ev
    WHERE ev."projectId" = ${projectId}
      AND ev.name IN ('email.bounce', 'email.complaint')
      AND ev."createdAt" >= (${since.toISOString()}::timestamptz AT TIME ZONE 'UTC')
    ORDER BY ev."createdAt" DESC
    LIMIT ${MAX_EVENTS}`;
}

/**
 * Per cause: its total, its count per source and per provider, and its most common response, in
 * one pass over the events through GROUPING SETS.
 */
export function insightsQuery(projectId: string, since: Date): Prisma.Sql {
  return Prisma.sql`
    WITH classified AS (
      SELECT
        ${causeCase()} AS cause,
        ${providerCase()} AS provider,
        CASE
          WHEN ev.campaign_id IS NOT NULL THEN 'campaign'
          WHEN ev.template_id IS NOT NULL THEN 'template'
          ELSE 'subject'
        END AS source_type,
        coalesce(ev.campaign_id, ev.template_id, ev.subject, '') AS source_key,
        nullif(left(ev.response, 300), '') AS response
      FROM (${recentEvents(projectId, since)}) ev
      LEFT JOIN contacts c ON c.id = ev."contactId"
    )
    SELECT
      cause,
      source_type,
      source_key,
      provider,
      CASE WHEN GROUPING(source_type, source_key, provider) = 7
        THEN mode() WITHIN GROUP (ORDER BY response) END AS example,
      count(*) AS count,
      GROUPING(source_type, source_key, provider) AS by_cause,
      GROUPING(provider) AS by_source
    FROM classified
    GROUP BY GROUPING SETS ((cause), (cause, source_type, source_key), (cause, provider))`;
}

interface GroupRow {
  cause: DeliverabilityCause;
  source_type: DeliverabilitySource['type'] | null;
  source_key: string | null;
  provider: string | null;
  example: string | null;
  count: bigint;
  by_cause: number;
  by_source: number;
}

export class DeliverabilityService {
  /**
   * Why the project's email didn't arrive over the last 30 days, grouped by cause, with the
   * sources and providers behind each. Cached for ten minutes: it reads up to 100k events.
   */
  public static async getInsights(projectId: string): Promise<DeliverabilityInsights> {
    return wrapRedis(Keys.Security.deliverability(projectId), () => this.computeInsights(projectId), TEN_MINUTES_IN_SECONDS);
  }

  /**
   * Unsubscribe every subscribed contact that keeps bouncing for a full mailbox or an
   * unreachable domain. Goes through ContactService so each one is tracked like any other
   * unsubscribe.
   */
  public static async unsubscribeRepeatSoftBounces(projectId: string): Promise<{updated: number}> {
    const ids = await this.repeatSoftBounceContactIds(projectId);
    let updated = 0;

    for (let i = 0; i < ids.length; i += BULK_UNSUBSCRIBE_BATCH) {
      const result = await ContactService.bulkUnsubscribe(projectId, ids.slice(i, i + BULK_UNSUBSCRIBE_BATCH));
      updated += result.updated;
    }

    await redis.del(Keys.Security.deliverability(projectId));
    return {updated};
  }

  private static windowStart(): Date {
    return new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000);
  }

  private static async computeInsights(projectId: string): Promise<DeliverabilityInsights> {
    const since = this.windowStart();

    const [rows, sent, repeatIds] = await Promise.all([
      prisma.$queryRaw<GroupRow[]>(insightsQuery(projectId, since)),
      this.countSent(projectId, since),
      this.repeatSoftBounceContactIds(projectId),
    ]);

    const issues = new Map<DeliverabilityCause, DeliverabilityIssue>();
    const issueFor = (cause: DeliverabilityCause) => {
      let issue = issues.get(cause);
      if (!issue) {
        issue = {cause, count: 0, sources: [], providers: [], example: null};
        issues.set(cause, issue);
      }
      return issue;
    };

    for (const row of rows) {
      const issue = issueFor(row.cause);
      const count = Number(row.count);
      // GROUPING() is a bitmask over (source_type, source_key, provider): 7 is the per-cause
      // total, 1 the per-source rows (provider rolled up), the rest the per-provider rows.
      if (row.by_cause === 7) {
        issue.count = count;
        issue.example = row.example;
      } else if (row.by_source === 1) {
        if (row.source_key) {
          issue.sources.push({type: row.source_type!, id: null, name: row.source_key, count});
        }
      } else if (row.provider) {
        issue.providers.push({name: row.provider, count});
      }
    }

    for (const issue of issues.values()) {
      issue.sources = issue.sources.sort((a, b) => b.count - a.count).slice(0, 3);
      // "Other" is the absence of a provider: it goes last whatever its size, and always shows,
      // so the named ones never look like the whole picture.
      const other = issue.providers.find(provider => provider.name === 'Other');
      const named = issue.providers.filter(provider => provider !== other).sort((a, b) => b.count - a.count);
      issue.providers = other ? [...named.slice(0, 3), other] : named.slice(0, 4);
    }

    await this.nameSources(projectId, [...issues.values()]);

    return {
      windowDays: WINDOW_DAYS,
      sent,
      issues: [...issues.values()].sort((a, b) => b.count - a.count),
      repeatSoftBounces: repeatIds.length,
    };
  }

  /** Swap campaign and template ids for their names. One deleted since gets a generic name and no id. */
  private static async nameSources(projectId: string, issues: DeliverabilityIssue[]): Promise<void> {
    const sources = issues.flatMap(issue => issue.sources);
    const campaignIds = sources.filter(s => s.type === 'campaign').map(s => s.name);
    const templateIds = sources.filter(s => s.type === 'template').map(s => s.name);

    const [campaigns, templates] = await Promise.all([
      campaignIds.length
        ? prisma.campaign.findMany({where: {id: {in: campaignIds}, projectId}, select: {id: true, name: true}})
        : [],
      templateIds.length
        ? prisma.template.findMany({where: {id: {in: templateIds}, projectId}, select: {id: true, name: true}})
        : [],
    ]);
    const names = new Map([...campaigns, ...templates].map(row => [row.id, row.name]));

    for (const source of sources) {
      if (source.type === 'subject') continue;
      const name = names.get(source.name);
      source.id = name ? source.name : null;
      source.name = name ?? (source.type === 'campaign' ? 'Deleted campaign' : 'Deleted template');
    }
  }

  /**
   * Outbound emails created in the window. Filtering on the source type lets Postgres range-scan
   * the (projectId, sourceType, createdAt) index three times instead of reading every email the
   * project ever sent.
   */
  private static async countSent(projectId: string, since: Date): Promise<number> {
    const [row] = await prisma.$queryRaw<[{count: bigint}]>`
      SELECT count(*) AS count FROM emails
      WHERE "projectId" = ${projectId}
        AND "sourceType" IN ('TRANSACTIONAL', 'CAMPAIGN', 'WORKFLOW')
        AND "createdAt" >= (${since.toISOString()}::timestamptz AT TIME ZONE 'UTC')`;
    return Number(row?.count ?? 0);
  }

  private static async repeatSoftBounceContactIds(projectId: string): Promise<string[]> {
    const rows = await prisma.$queryRaw<{id: string}[]>`
      SELECT c.id
      FROM (${recentEvents(projectId, this.windowStart())}) ev
      JOIN contacts c ON c.id = ev."contactId"
      WHERE ev.name = 'email.bounce' AND c.subscribed
      GROUP BY c.id
      HAVING count(*) FILTER (WHERE ${causeCase()} = ANY(${REPEATING_CAUSES})) >= ${REPEAT_THRESHOLD}`;
    return rows.map(row => row.id);
  }
}
