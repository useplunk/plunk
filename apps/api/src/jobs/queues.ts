/**
 * Every BullMQ queue, on one connection. The API process enqueues through these; the worker
 * process consumes them through the job definitions in this folder.
 */

import {Queue} from 'bullmq';
import type {RedisOptions} from 'ioredis';

import type {BulkContactActionJobData, CampaignBatchJobData, CampaignCancelCleanupJobData, CardVerificationJobData, ContactFieldsJobData, ContactImportJobData, InboundEmailJobData, MeterEventJobData, ScheduledCampaignJobData, SendEmailJobData, WorkflowStepJobData} from './jobData.js';
import {REDIS_URL} from '../app/constants.js';
import {redisOptions} from '../database/redis.js';

/** A recurring job carries no data: each run works out what is due when it starts */
type ScheduledJobData = Record<string, never>;

/** BullMQ requires both settings on the connections its blocking commands run on */
export const queueConnection = {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
  ...redisOptions(REDIS_URL),
} satisfies RedisOptions;

interface QueuePolicy {
  attempts: number;
  /** First retry delay; later retries back off exponentially */
  backoffMs: number;
  /** How many finished jobs Redis keeps, or true to drop them as soon as they finish */
  keepCompleted: number | true;
  keepFailed: number | true;
}

function defineQueue<T>(name: string, policy: QueuePolicy): Queue<T> {
  return new Queue<T>(name, {
    connection: queueConnection,
    defaultJobOptions: {
      attempts: policy.attempts,
      backoff: {type: 'exponential', delay: policy.backoffMs},
      removeOnComplete: policy.keepCompleted,
      removeOnFail: policy.keepFailed,
    },
  });
}

/** The maintenance sweeps: idempotent, so a failed run is simply repeated by the next one */
const SWEEP: QueuePolicy = {attempts: 2, backoffMs: 30000, keepCompleted: 20, keepFailed: 50};
const CLEANUP: QueuePolicy = {attempts: 2, backoffMs: 30000, keepCompleted: 5, keepFailed: 20};

export const emailQueue = defineQueue<SendEmailJobData>('email', {
  attempts: 3,
  backoffMs: 2000,
  keepCompleted: 1000,
  keepFailed: 5000,
});

// The only copy of a received email, so it is retried for most of an hour. A finished job is
// dropped at once: its data holds the whole message when SES sends the content through SNS.
export const inboundEmailQueue = defineQueue<InboundEmailJobData>('inbound-email', {
  attempts: 10,
  backoffMs: 5000,
  keepCompleted: true,
  keepFailed: 500,
});

export const campaignQueue = defineQueue<CampaignBatchJobData>('campaign', {
  attempts: 3,
  backoffMs: 5000,
  keepCompleted: 100,
  keepFailed: 500,
});

export const workflowQueue = defineQueue<WorkflowStepJobData>('workflow', {
  attempts: 3,
  backoffMs: 2000,
  keepCompleted: 1000,
  keepFailed: 5000,
});

export const scheduledQueue = defineQueue<ScheduledCampaignJobData>('scheduled', {
  attempts: 3,
  backoffMs: 10000,
  keepCompleted: 100,
  keepFailed: 500,
});

export const importQueue = defineQueue<ContactImportJobData>('import', {
  attempts: 2,
  backoffMs: 5000,
  keepCompleted: 50,
  keepFailed: 100,
});

export const segmentCountQueue = defineQueue<ScheduledJobData>('segment-count', {
  attempts: 3,
  backoffMs: 10000,
  keepCompleted: 10,
  keepFailed: 50,
});

export const domainVerificationQueue = defineQueue<ScheduledJobData>('domain-verification', {
  attempts: 3,
  backoffMs: 10000,
  keepCompleted: 10,
  keepFailed: 50,
});

export const apiRequestCleanupQueue = defineQueue<ScheduledJobData>('api-request-cleanup', CLEANUP);
export const apiKeyExpiryQueue = defineQueue<ScheduledJobData>('api-key-expiry', CLEANUP);
export const idempotencyKeyCleanupQueue = defineQueue<ScheduledJobData>(
  'idempotency-key-cleanup',
  CLEANUP,
);
export const mcpCleanupQueue = defineQueue<ScheduledJobData>('mcp-cleanup', CLEANUP);
export const emailBodyCleanupQueue = defineQueue<ScheduledJobData>('email-body-cleanup', CLEANUP);

export const campaignCancelCleanupQueue = defineQueue<CampaignCancelCleanupJobData>('campaign-cancel-cleanup', {
  // Retried generously: the job is idempotent (it deletes what is left and re-checks
  // before promoting the campaign), and a campaign stuck at CANCELLED with nothing
  // sent is precisely the state this feature exists to avoid.
  attempts: 5,
  backoffMs: 10000,
  keepCompleted: 100,
  keepFailed: 500,
});

export const bulkContactQueue = defineQueue<BulkContactActionJobData>('bulk-contact-actions', {
  attempts: 2,
  backoffMs: 5000,
  keepCompleted: 50,
  keepFailed: 100,
});

export const meterQueue = defineQueue<MeterEventJobData>('meter', {
  attempts: 10,
  backoffMs: 5000,
  keepCompleted: 5000,
  keepFailed: 10000,
});

// Retries here only cover soft failures (network, Stripe 5xx, issuer timeouts). A hard
// decline is a verdict, not a failure, so the processor resolves it without throwing.
export const cardVerificationQueue = defineQueue<CardVerificationJobData>('card-verification', {
  attempts: 4,
  backoffMs: 10000,
  keepCompleted: 500,
  keepFailed: 1000,
});

export const campaignStatsSweepQueue = defineQueue<ScheduledJobData>('campaign-stats-sweep', {
  ...SWEEP,
  backoffMs: 10000,
});
export const cardVerificationSweepQueue = defineQueue<ScheduledJobData>('card-verification-sweep', SWEEP);
export const snoozeSweepQueue = defineQueue<ScheduledJobData>('snooze-sweep', SWEEP);
export const scheduledEmailSweepQueue = defineQueue<ScheduledJobData>('scheduled-email-sweep', SWEEP);

/**
 * One job per project at a time: the job id is the project, so writes that discover new keys
 * while a scan is queued collapse onto it. Finished jobs are dropped so the id frees up.
 */
export const contactFieldsQueue = defineQueue<ContactFieldsJobData>('contact-fields', {
  attempts: 2,
  backoffMs: 30000,
  keepCompleted: true,
  keepFailed: true,
});
