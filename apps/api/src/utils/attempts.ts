import {redis} from '../database/redis.js';

/**
 * Count one attempt under `key` and say whether it is within `limit` for the window. Counting
 * first, in one Redis transaction, is what makes the limit hold against many requests fired at
 * once: checking and counting separately would let a burst through before any of it was counted.
 *
 * @returns Whether this attempt may go ahead, and the seconds until the window resets
 */
export async function countAttempt(
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<{allowed: boolean; retryAfter: number}> {
  // SET NX starts the window with its expiry only for the first attempt; INCR keeps that expiry
  const results = await redis.multi().set(key, 0, 'EX', windowSeconds, 'NX').incr(key).ttl(key).exec();
  const attempts = Number(results?.[1]?.[1] ?? 0);
  const ttl = Number(results?.[2]?.[1] ?? -1);

  return {allowed: attempts <= limit, retryAfter: ttl > 0 ? ttl : windowSeconds};
}
