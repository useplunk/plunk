/**
 * Clears out what the hosted MCP server's OAuth server leaves behind: expired tokens and codes,
 * connections whose app stopped refreshing its token, and apps that registered but that nobody connected.
 */

import {prisma} from '../database/prisma.js';

import {inBatches} from './batches.js';
import {defineJob} from './job.js';
import {mcpCleanupQueue} from './queues.js';

const BATCH_SIZE = 10000;

export async function cleanUpMcp(): Promise<{expired: number; connectionsEnded: number; clientsDeleted: number}> {
  const expired = await inBatches(
    BATCH_SIZE,
    () => prisma.$executeRaw`
      DELETE FROM "oauth_records"
      WHERE "id" IN (
        SELECT "id" FROM "oauth_records"
        WHERE "expiresAt" < NOW()
        LIMIT ${BATCH_SIZE}
      )
    `,
  );

  // Without a refresh token the app can't come back, so it shouldn't be listed as connected. A day's
  // margin leaves alone the ones still being set up.
  const connectionsEnded = await prisma.$executeRaw`
    UPDATE "mcp_connections" c
    SET "revokedAt" = NOW()
    WHERE c."revokedAt" IS NULL
      AND c."createdAt" < NOW() - INTERVAL '1 day'
      AND NOT EXISTS (
        SELECT 1 FROM "oauth_records" r
        WHERE r."grantId" = c."grantId" AND r."model" = 'RefreshToken'
      )
  `;

  const clientsDeleted = await inBatches(
    BATCH_SIZE,
    () => prisma.$executeRaw`
      DELETE FROM "oauth_records"
      WHERE "id" IN (
        SELECT r."id" FROM "oauth_records" r
        WHERE r."model" = 'Client'
          AND r."createdAt" < NOW() - INTERVAL '30 days'
          AND NOT EXISTS (SELECT 1 FROM "mcp_connections" c WHERE c."clientId" = r."payload"->>'client_id')
        LIMIT ${BATCH_SIZE}
      )
    `,
  );

  return {expired, connectionsEnded, clientsDeleted};
}

export const mcpCleanupJob = defineJob({
  queue: mcpCleanupQueue,
  process: () => cleanUpMcp(),
  settings: {concurrency: 1},
  schedule: '30 3 * * *',
});
