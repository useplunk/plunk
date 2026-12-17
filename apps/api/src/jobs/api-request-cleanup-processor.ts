/**
 * Deletes API request logs past their retention, so the table does not grow without bound.
 */

import signale from 'signale';

import {prisma} from '../database/prisma.js';

import {inBatches} from './batches.js';
import {defineJob} from './job.js';
import {apiRequestCleanupQueue} from './queues.js';

const RETENTION_DAYS = 30;
const BATCH_SIZE = 10000;

export async function deleteOldApiRequests(): Promise<{deleted: number}> {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - RETENTION_DAYS);

  // deleteMany has no LIMIT, so bound each statement with a subselect
  const deleted = await inBatches(
    BATCH_SIZE,
    () => prisma.$executeRaw`
      DELETE FROM "api_requests"
      WHERE "id" IN (
        SELECT "id" FROM "api_requests"
        WHERE "createdAt" < ${cutoff}
        LIMIT ${BATCH_SIZE}
      )
    `,
    {onBatch: total => signale.info(`[API-REQUEST-CLEANUP] Deleted ${total} records so far, continuing...`)},
  );

  return {deleted};
}

export const apiRequestCleanupJob = defineJob({
  queue: apiRequestCleanupQueue,
  process: () => deleteOldApiRequests(),
  settings: {concurrency: 1},
  schedule: '0 3 * * *', // Daily at 3 AM
});
