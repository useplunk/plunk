import {PrismaClient} from '@plunk/db';
import signale from 'signale';

import {DIRECT_DATABASE_URL, NODE_ENV} from '../app/constants.js';

/**
 * Background Index Builder
 * Builds indexes on the largest tables after the worker has booted, instead of in a
 * Prisma migration. Migrations run in the container entrypoint before anything starts,
 * and building an index over "emails", "events" or "contacts" on a large install takes
 * minutes to tens of minutes even with CONCURRENTLY -- the whole application would stay
 * down for that long. A plain CREATE INDEX would additionally block every write to the
 * table until it finished.
 *
 * These indexes are therefore not in schema.prisma or the migrations folder. Do not add
 * them there: a Prisma migration would bring the boot-time build back.
 *
 * Safe to run on every boot and from several workers at once:
 *   - A session advisory lock lets one process build; the others skip.
 *   - Existing valid indexes are skipped, so after the first build this is a cheap no-op.
 *   - A build interrupted by a deploy or crash leaves an INVALID index behind, which
 *     Postgres ignores for queries. It is dropped and rebuilt on the next boot.
 *   - Every step fails on its own: a failure is logged and the next step still runs.
 *
 * Only runs in production, so development databases do not drift from the migration
 * history (prisma migrate dev would flag the extra indexes and offer a reset).
 */

interface BackgroundIndex {
  name: string;
  sql: string;
  /** Extension the index depends on, created first if missing */
  extension?: string;
  /** An older index this one supersedes, dropped once this one is valid */
  replaces?: string;
}

interface StatisticsTarget {
  table: string;
  column: string;
  target: number;
}

// Ordered cheapest first, so the quick wins land before the long emails build
const INDEXES: BackgroundIndex[] = [
  {
    // Requests made by one API key, most recent first. api_requests keeps 30 days, so this
    // is small next to the emails builds, but it is written on every API call.
    name: 'api_requests_apiKeyId_createdAt_idx',
    sql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "api_requests_apiKeyId_createdAt_idx" ON "api_requests"("apiKeyId", "createdAt" DESC) WHERE "apiKeyId" IS NOT NULL`,
  },
  {
    // Contact list: ORDER BY createdAt DESC, id DESC LIMIT n as an ordered walk instead of
    // sorting every contact in the project. Only the default descending sort is covered,
    // since the id tiebreaker is always descending.
    name: 'contacts_projectId_createdAt_id_idx',
    sql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "contacts_projectId_createdAt_id_idx" ON "contacts"("projectId", "createdAt" DESC, "id" DESC)`,
  },
  {
    // Contact search: email ILIKE '%term%', which no btree can serve. Needed alongside the
    // index above: with only the ordered walk, a term with few or no matches walks the
    // whole project looking for rows that do not exist. Trigram indexes serve ILIKE as
    // well as LIKE, so search stays case-insensitive.
    name: 'contacts_email_trgm_idx',
    sql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "contacts_email_trgm_idx" ON "contacts" USING GIN ("email" gin_trgm_ops)`,
    extension: 'pg_trgm',
  },
  {
    // Dashboard and analytics event counts per project over a createdAt range.
    name: 'events_projectId_createdAt_idx',
    sql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "events_projectId_createdAt_idx" ON "events"("projectId", "createdAt")`,
  },
  {
    // Activity feed: a project's own events, newest first. Plunk writes an email.* event for
    // every delivery, open and click, so on a sending project those are nearly every row,
    // and the plain (projectId, createdAt) walk reads through all of them to fill a page.
    // The predicate must match ActivityService.fetchRecentCustomEventIds character for
    // character, or the planner will not use this index.
    name: 'events_projectId_createdAt_custom_idx',
    sql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "events_projectId_createdAt_custom_idx" ON "events"("projectId", "createdAt" DESC) WHERE "name" NOT LIKE 'email.%'`,
  },
  {
    // Activity feed: each workflow's newest executions as an ordered walk, merged across a
    // project's workflows. Without it the feed loads every execution the project ever had.
    name: 'workflow_executions_workflowId_startedAt_idx',
    sql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "workflow_executions_workflowId_startedAt_idx" ON "workflow_executions"("workflowId", "startedAt" DESC)`,
  },
  {
    // Campaign unsubscribe drill-down (CampaignService.listRecipients, type=unsubscribed).
    // Partial, so it holds only the opted-out rows and each page is a short ordered walk.
    // The predicate must match the list query's `"unsubscribedAt" IS NOT NULL`, or the
    // planner will not use it. Still a full scan of "emails" to build, but it writes almost
    // nothing, so it goes ahead of the stats index below.
    name: 'emails_campaignId_unsubscribedAt_idx',
    sql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "emails_campaignId_unsubscribedAt_idx" ON "emails"("campaignId", "unsubscribedAt" DESC, "id" DESC) WHERE "unsubscribedAt" IS NOT NULL`,
  },
  {
    // Campaign open and click drill-downs (CampaignService.listRecipients, type=opened and
    // type=clicked), built like the unsubscribe index above: partial, carrying the sort, so
    // each page is a short ordered walk. Larger than that one, since opens are common, but
    // each holds only engaged campaign rows. The predicates must match the list query's
    // `"openedAt" IS NOT NULL` / `"clickedAt" IS NOT NULL`, or the planner will not use them.
    // `"campaignId" IS NOT NULL` keeps transactional opens out -- on a project that mostly
    // sends transactional mail those are nearly every opened row -- and costs the planner
    // nothing: the query's `"campaignId" = $1` is strict, so it implies the column is set.
    name: 'emails_campaignId_openedAt_idx',
    sql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "emails_campaignId_openedAt_idx" ON "emails"("campaignId", "openedAt" DESC, "id" DESC) WHERE "openedAt" IS NOT NULL AND "campaignId" IS NOT NULL`,
  },
  {
    name: 'emails_campaignId_clickedAt_idx',
    sql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "emails_campaignId_clickedAt_idx" ON "emails"("campaignId", "clickedAt" DESC, "id" DESC) WHERE "clickedAt" IS NOT NULL AND "campaignId" IS NOT NULL`,
  },
  {
    // Scheduled transactional emails (`delivery.at`): the scheduled-email sweep's "what is
    // overdue?" query and the dashboard's upcoming list. Partial, so it only ever holds the
    // emails still waiting for their time, a tiny slice of the table. The predicate must
    // match `status = 'SCHEDULED'` in those queries, or the planner will not use it.
    name: 'emails_scheduledFor_scheduled_idx',
    sql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "emails_scheduledFor_scheduled_idx" ON "emails"("scheduledFor") WHERE "status" = 'SCHEDULED'`,
  },
  {
    // Retention cleanup (email-body-cleanup-processor): each batch takes the oldest emails
    // past the window that still have a body or attachments. Partial, so cleared rows drop
    // out and every batch is a short range scan instead of a walk past every old email.
    // The predicate must match the job's `"body" <> '' OR "attachments" IS NOT NULL`
    // character for character, or the planner will not use it. Supersedes the body-only
    // index from migration 20260710140000, which misses rows whose body was blanked before
    // attachments were cleared.
    name: 'emails_createdAt_purgeable_idx',
    sql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "emails_createdAt_purgeable_idx" ON "emails"("createdAt") WHERE "body" <> '' OR "attachments" IS NOT NULL`,
    replaces: 'emails_createdAt_unpurged_idx',
  },
  {
    // Retention cleanup of received email (email-body-cleanup-processor): the body copy in
    // email.received events past the window. Partial, so cleared events drop out and each
    // batch is a short range scan instead of a walk past every old event. The predicate must
    // match the job's `"name" = 'email.received' AND ("data" -> 'body') IS NOT NULL`
    // character for character, or the planner will not use it.
    name: 'events_createdAt_inbound_body_idx',
    sql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "events_createdAt_inbound_body_idx" ON "events"("createdAt") WHERE "name" = 'email.received' AND ("data" -> 'body') IS NOT NULL`,
  },
  {
    // Dashboard and analytics stats: per-project counts over a createdAt range. INCLUDE
    // lets those counts be answered from the index alone, without fetching email rows,
    // which are wide because of the stored body. Covers every column the analytics
    // overview and timeseries read: each lifecycle timestamp, the stream, and the
    // simulator flag they filter on.
    name: 'emails_projectId_createdAt_stats_idx',
    sql: `CREATE INDEX CONCURRENTLY IF NOT EXISTS "emails_projectId_createdAt_stats_idx" ON "emails"("projectId", "createdAt") INCLUDE ("sourceType", "simulated", "sentAt", "deliveredAt", "openedAt", "clickedAt", "bouncedAt", "complainedAt")`,
    replaces: 'emails_projectId_createdAt_idx',
  },
  {
    // One email per contact per campaign: CampaignService.processBatch skips contacts that
    // already have one, and this stops two runs of the same batch both getting past that
    // check. If old duplicates exist the build fails and is logged; the skip still holds.
    name: 'emails_campaignId_contactId_key',
    sql: `CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS "emails_campaignId_contactId_key" ON "emails"("campaignId", "contactId") WHERE "campaignId" IS NOT NULL`,
  },
];

const STATISTICS_TARGETS: StatisticsTarget[] = [
  {
    // With the default target, ILIKE selectivity estimates swing so far that the planner
    // uses the trigram index for some search terms and skips it for others that match
    // just as many rows. More samples make that choice consistent.
    table: 'contacts',
    column: 'email',
    target: 1000,
  },
];

// Arbitrary constant identifying this job's advisory lock
const ADVISORY_LOCK_KEY = 7_391_004_221;

/**
 * Advisory locks and session settings belong to one connection, so this job uses its own
 * single-connection client instead of the shared pool. The direct URL bypasses any pooler,
 * which would break both session locks and CONCURRENTLY.
 */
function createSingleConnectionClient(): PrismaClient {
  const url = new URL(DIRECT_DATABASE_URL);
  url.searchParams.set('connection_limit', '1');
  return new PrismaClient({datasourceUrl: url.toString()});
}

function secondsSince(startedAt: number): number {
  return Math.round((Date.now() - startedAt) / 1000);
}

async function ensureIndex(client: PrismaClient, index: BackgroundIndex): Promise<void> {
  const [existing] = await client.$queryRaw<{valid: boolean}[]>`
    SELECT indisvalid AS valid FROM pg_index WHERE indexrelid = to_regclass(${`"${index.name}"`})
  `;

  if (existing?.valid) {
    return;
  }

  if (index.extension) {
    await client.$executeRawUnsafe(`CREATE EXTENSION IF NOT EXISTS ${index.extension}`);
  }

  if (existing) {
    // We hold the lock, so no other process is building it: this is a leftover
    signale.warn(`[INDEX-BUILDER] Dropping invalid index ${index.name} from an interrupted build`);
    await client.$executeRawUnsafe(`DROP INDEX CONCURRENTLY IF EXISTS "${index.name}"`);
  }

  signale.info(`[INDEX-BUILDER] Building ${index.name}...`);
  const startedAt = Date.now();
  await client.$executeRawUnsafe(index.sql);
  signale.success(`[INDEX-BUILDER] Built ${index.name} in ${secondsSince(startedAt)}s`);
}

/**
 * Drops the index a valid replacement supersedes. Only ever runs after the replacement is
 * valid, so queries are never left without either one.
 */
async function dropReplacedIndex(client: PrismaClient, index: BackgroundIndex): Promise<void> {
  if (!index.replaces) {
    return;
  }

  const [replacement] = await client.$queryRaw<{valid: boolean}[]>`
    SELECT indisvalid AS valid FROM pg_index WHERE indexrelid = to_regclass(${`"${index.name}"`})
  `;
  const [old] = await client.$queryRaw<{exists: boolean}[]>`
    SELECT to_regclass(${`"${index.replaces}"`}) IS NOT NULL AS exists
  `;

  if (!replacement?.valid || !old?.exists) {
    return;
  }

  signale.info(`[INDEX-BUILDER] Dropping ${index.replaces}, superseded by ${index.name}...`);
  await client.$executeRawUnsafe(`DROP INDEX CONCURRENTLY IF EXISTS "${index.replaces}"`);
  signale.success(`[INDEX-BUILDER] Dropped ${index.replaces}`);
}

async function ensureStatisticsTarget(client: PrismaClient, stats: StatisticsTarget): Promise<void> {
  const [current] = await client.$queryRaw<{target: number}[]>`
    SELECT COALESCE(attstattarget, -1)::int AS target
    FROM pg_attribute
    WHERE attrelid = to_regclass(${`"${stats.table}"`}) AND attname = ${stats.column}
  `;

  if (!current || current.target === stats.target) {
    return;
  }

  // SET STATISTICS takes a lock that does not block reads or writes. The new target only
  // applies from the next ANALYZE, so run one for this column rather than waiting for
  // autovacuum to get to it.
  signale.info(`[INDEX-BUILDER] Raising statistics target of ${stats.table}.${stats.column} to ${stats.target}...`);
  const startedAt = Date.now();
  await client.$executeRawUnsafe(
    `ALTER TABLE "${stats.table}" ALTER COLUMN "${stats.column}" SET STATISTICS ${stats.target}`,
  );
  await client.$executeRawUnsafe(`ANALYZE "${stats.table}" ("${stats.column}")`);
  signale.success(`[INDEX-BUILDER] Analyzed ${stats.table}.${stats.column} in ${secondsSince(startedAt)}s`);
}

export async function buildBackgroundIndexes(): Promise<void> {
  if (NODE_ENV !== 'production') {
    return;
  }

  const client = createSingleConnectionClient();

  try {
    const [lock] = await client.$queryRaw<{locked: boolean}[]>`
      SELECT pg_try_advisory_lock(${ADVISORY_LOCK_KEY}::bigint) AS locked
    `;
    if (!lock?.locked) {
      signale.info('[INDEX-BUILDER] Another process is building indexes, skipping');
      return;
    }

    // A legitimate build can take far longer than any timeout set for app queries
    await client.$executeRawUnsafe('SET statement_timeout = 0');

    // Missing indexes only cost performance, so failures are logged, never thrown: the
    // worker must not go down over them, and one failure must not hold up the rest
    for (const index of INDEXES) {
      try {
        await ensureIndex(client, index);
        await dropReplacedIndex(client, index);
      } catch (error) {
        signale.error(`[INDEX-BUILDER] Failed to build ${index.name}, will retry on next boot:`, error);
      }
    }

    for (const stats of STATISTICS_TARGETS) {
      try {
        await ensureStatisticsTarget(client, stats);
      } catch (error) {
        signale.error(`[INDEX-BUILDER] Failed to set statistics on ${stats.table}.${stats.column}:`, error);
      }
    }
  } catch (error) {
    signale.error('[INDEX-BUILDER] Failed to run, will retry on next boot:', error);
  } finally {
    // Closing the connection also releases the advisory lock
    await client.$disconnect();
  }
}
