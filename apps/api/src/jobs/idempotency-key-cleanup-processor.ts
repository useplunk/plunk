/**
 * Deletes idempotency claims past their expiresAt, which both bounds table growth and is what
 * makes an expired key reusable. Runs hourly, since the TTL is measured in hours.
 *
 * Also sweeps expired throttle claims (`delivery.throttle` on /v1/send). Those do not depend
 * on the sweep to become reusable -- a send takes over an expired claim in place -- so this
 * only keeps the table from growing with every notification ever throttled. Claims held
 * forever (expiresAt null) and claims of emails still scheduled are never touched.
 */

import {prisma} from '../database/prisma.js';

import {inBatches} from './batches.js';
import {defineJob} from './job.js';
import {idempotencyKeyCleanupQueue} from './queues.js';

const BATCH_SIZE = 10000;

export async function deleteExpiredClaims(): Promise<{deleted: number; throttleClaimsDeleted: number}> {
  // deleteMany has no LIMIT, so bound each statement with a subselect
  const deleted = await inBatches(
    BATCH_SIZE,
    () => prisma.$executeRaw`
      DELETE FROM "idempotency_keys"
      WHERE "id" IN (
        SELECT "id" FROM "idempotency_keys"
        WHERE "expiresAt" < NOW()
        LIMIT ${BATCH_SIZE}
      )
    `,
  );

  const throttleClaimsDeleted = await inBatches(
    BATCH_SIZE,
    () => prisma.$executeRaw`
      DELETE FROM "throttle_claims"
      WHERE "id" IN (
        SELECT "id" FROM "throttle_claims"
        WHERE "expiresAt" < NOW()
        LIMIT ${BATCH_SIZE}
      )
    `,
  );

  return {deleted, throttleClaimsDeleted};
}

export const idempotencyKeyCleanupJob = defineJob({
  queue: idempotencyKeyCleanupQueue,
  process: () => deleteExpiredClaims(),
  settings: {concurrency: 1},
  // Hourly: expiry is what makes a key reusable, so the sweep should track the TTL
  schedule: '0 * * * *',
});
