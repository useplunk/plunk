import {type Processor, type Queue, Worker} from 'bullmq';
import signale from 'signale';

import {redis} from '../database/redis.js';

interface WorkerSettings {
  concurrency: number;
  limiter?: {max: number; duration: number};
}

export interface JobDefinition<T = unknown> {
  queue: Queue<T>;
  process: Processor<T>;
  /** Fixed, or computed at startup (the email worker sizes itself from the SES quota) */
  settings: WorkerSettings | (() => Promise<WorkerSettings>);
  /** For recurring jobs: a cron pattern, registered by the worker process on startup */
  schedule?: string;
}

/** The worker holds jobs of every data type in one list; each job's own code stays typed */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyJobDefinition = JobDefinition<any>;

export function defineJob<T>(definition: JobDefinition<T>): JobDefinition<T> {
  return definition;
}

function logPrefix(queue: Queue): string {
  return `[${queue.name.toUpperCase()}]`;
}

export async function startWorker<T>(job: JobDefinition<T>): Promise<Worker<T>> {
  const settings = typeof job.settings === 'function' ? await job.settings() : job.settings;
  const prefix = logPrefix(job.queue);

  const worker = new Worker<T>(job.queue.name, job.process, {
    connection: job.queue.opts.connection,
    ...settings,
  });

  if (job.schedule) {
    worker.on('completed', completed => {
      signale.success(`${prefix} Job ${completed.id} completed:`, completed.returnvalue ?? '');
    });
  }

  worker.on('failed', (failed, error) => {
    signale.error(`${prefix} Job ${failed?.id} failed (attempt ${failed?.attemptsMade}):`, error);
  });

  // Without a listener, BullMQ's 'error' (Redis trouble) is thrown as an uncaught exception
  worker.on('error', error => {
    signale.error(`${prefix} Worker error:`, error);
  });

  return worker;
}

/**
 * Register a recurring job's cron pattern. The scheduler id is the queue name, so changing the
 * pattern replaces the schedule instead of adding a second one. Repeatables registered before
 * job schedulers existed (`queue.add` with `repeat`) are removed first, or they would keep
 * firing alongside.
 */
export async function registerSchedule<T>(job: JobDefinition<T>): Promise<void> {
  if (!job.schedule) {
    return;
  }

  const queue = job.queue as Queue;

  // Read from Redis itself: BullMQ throws on a repeatable from before it hashed their keys, which
  // is keyed `name:jobId:endDate:tz:pattern`, and has no call to remove one
  const schedules = await redis.zrange(queue.toKey('repeat'), 0, -1, 'WITHSCORES');
  for (let i = 0; i < schedules.length; i += 2) {
    const key = schedules[i]!;
    const nextRun = schedules[i + 1]!;
    if (key === queue.name) {
      continue;
    }
    if (!key.includes(':')) {
      await queue.removeJobScheduler(key);
      continue;
    }
    await redis.zrem(queue.toKey('repeat'), key);
    for (const run of await queue.getDelayed()) {
      if (run.id?.endsWith(`:${nextRun}`) && !run.id.startsWith(`repeat:${queue.name}:`)) {
        await run.remove();
      }
    }
  }

  await queue.upsertJobScheduler(queue.name, {pattern: job.schedule}, {name: queue.name, data: {}});
}
