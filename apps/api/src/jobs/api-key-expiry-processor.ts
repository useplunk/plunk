import type {ApiKeyExpiryJobData} from '@plunk/types';
import {Worker} from 'bullmq';
import type {RedisOptions} from 'ioredis';
import signale from 'signale';

import {REDIS_URL} from '../app/constants.js';
import {prisma} from '../database/prisma.js';
import {ApiKeyService} from '../services/ApiKeyService.js';
import {SecurityNoticeService} from '../services/SecurityNoticeService.js';
import {parseRedisUrl} from '../utils/redis.js';

const WARN_WITHIN_DAYS = 7;
const BATCH_SIZE = 500;

/**
 * Emails each project's admins once about secret keys that stop working within 7 days. A key is
 * marked (expiryWarnedAt) before the email goes out, so a crash can't warn twice; a missed warning
 * is the lesser failure. Rolled keys are skipped: their replacement already exists.
 */
export async function warnExpiringApiKeys(): Promise<{keys: number; projects: number}> {
  let keys = 0;
  const projects = new Set<string>();

  for (;;) {
    const batch = await ApiKeyService.findExpiringUnwarned(WARN_WITHIN_DAYS, BATCH_SIZE);
    if (batch.length === 0) {
      break;
    }

    await prisma.apiKey.updateMany({
      where: {id: {in: batch.map(k => k.id)}},
      data: {expiryWarnedAt: new Date()},
    });

    const byProject = new Map<string, {name: string; expiresOn: string}[]>();
    for (const key of batch) {
      const list = byProject.get(key.projectId) ?? [];
      list.push({name: key.name, expiresOn: key.expiresAt!.toISOString().slice(0, 10)});
      byProject.set(key.projectId, list);
    }

    for (const [projectId, expiring] of byProject) {
      await SecurityNoticeService.notifyAdmins(projectId, {event: 'api-keys-expiring', expiring});
      projects.add(projectId);
    }

    keys += batch.length;
    if (batch.length < BATCH_SIZE) {
      break;
    }
  }

  return {keys, projects: projects.size};
}

export function createApiKeyExpiryWorker(): Worker<ApiKeyExpiryJobData> {
  const redisConnection: RedisOptions = {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    ...parseRedisUrl(REDIS_URL),
  };

  const worker = new Worker<ApiKeyExpiryJobData>('api-key-expiry', () => warnExpiringApiKeys(), {
    connection: redisConnection,
    concurrency: 1,
  });

  worker.on('completed', job => {
    signale.success(`[API-KEY-EXPIRY] Job ${job.id} completed:`, job.returnvalue);
  });

  worker.on('failed', (job, err) => {
    signale.error(`[API-KEY-EXPIRY] Job ${job?.id} failed:`, err);
  });

  return worker;
}
