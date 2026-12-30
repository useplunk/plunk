import {Queue} from 'bullmq';
import {afterEach, beforeEach, describe, expect, it} from 'vitest';

import {redis} from '../../database/redis.js';
import {defineJob, registerSchedule} from '../job.js';
import {queueConnection} from '../queues.js';

describe('registerSchedule', () => {
  let queue: Queue;
  const register = (schedule: string) =>
    registerSchedule(defineJob({queue, process: async () => undefined, settings: {concurrency: 1}, schedule}));

  beforeEach(() => {
    queue = new Queue('schedule-test', {connection: queueConnection});
  });

  afterEach(async () => {
    await queue.obliterate({force: true});
    await queue.close();
  });

  it('replaces its own schedule when the pattern changes', async () => {
    await register('0 3 * * *');
    await register('0 4 * * *');

    expect((await queue.getJobSchedulers()).map(s => [s.key, s.pattern])).toEqual([['schedule-test', '0 4 * * *']]);
    expect(await queue.getDelayedCount()).toBe(1);
  });

  it.each([
    ['before BullMQ hashed the keys', 'schedule-test:::UTC:0 3 * * *'],
    ['after BullMQ hashed the keys', '3f2b8a5d0c6e4f7198a2b3c4d5e6f708'],
  ])('removes a repeatable registered %s, with its next run and nothing else', async (_, key) => {
    const nextRun = Date.now() + 3_600_000;
    // The oldest repeatables had a hash of the key in the id of their next run, not the key itself
    const runId = `repeat:${key.includes(':') ? 'c0ffee00c0ffee00c0ffee00c0ffee00' : key}:${nextRun}`;
    await redis.zadd(queue.toKey('repeat'), nextRun, key);
    if (!key.includes(':')) await redis.hset(queue.toKey(`repeat:${key}`), {name: 'old', pattern: '0 3 * * *'});
    await redis.zadd(queue.toKey('delayed'), nextRun * 4096, runId);
    await redis.hset(queue.toKey(runId), {
      name: 'old',
      data: '{}',
      opts: '{}',
      timestamp: Date.now(),
      delay: 3_600_000,
    });
    const retry = await queue.add('retry', {}, {delay: 60_000});

    await register('0 3 * * *');

    expect(await redis.zrange(queue.toKey('repeat'), 0, -1)).toEqual(['schedule-test']);
    const delayed = await queue.getDelayed();
    expect(delayed.map(job => job.id)).toContain(retry.id);
    expect(delayed.map(job => job.id)).not.toContain(runId);
    expect(delayed).toHaveLength(2);
    expect(await redis.exists(queue.toKey(runId))).toBe(0);
  });
});
