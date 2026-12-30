import type {Queue} from 'bullmq';

import {redis} from '../database/redis.js';

/**
 * Removes every schedule of a recurring job except the one named after its queue, or they would keep
 * firing alongside. Plunk before 0.20 added them as repeatables (`queue.add` with `repeat`); this file can
 * go once upgrading straight from there is no longer supported.
 */
export async function removeOldSchedules(queue: Queue): Promise<void> {
  // Read from Redis itself: BullMQ's own list throws on a repeatable from before it hashed their keys
  const entries = await redis.zrange(queue.toKey('repeat'), 0, -1, 'WITHSCORES');

  for (let i = 0; i < entries.length; i += 2) {
    const key = entries[i]!;
    const nextRun = entries[i + 1]!;
    if (key === queue.name) {
      continue;
    }
    if (isUnhashedKey(key)) {
      await removeUnhashedRepeatable(queue, key, nextRun);
    } else {
      await queue.removeJobScheduler(key);
    }
  }
}

/** `name:jobId:endDate:tz:pattern`, where later keys are a hash */
function isUnhashedKey(key: string): boolean {
  return key.includes(':');
}

/** BullMQ has no call for this. The next run's id ends in its time, but starts with a hash we cannot derive. */
async function removeUnhashedRepeatable(queue: Queue, key: string, nextRun: string): Promise<void> {
  await redis.zrem(queue.toKey('repeat'), key);

  for (const job of await queue.getDelayed()) {
    const isCurrentSchedule = job.id?.startsWith(`repeat:${queue.name}:`);
    if (job.id?.endsWith(`:${nextRun}`) && !isCurrentSchedule) {
      await job.remove();
    }
  }
}
