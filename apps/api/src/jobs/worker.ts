/**
 * The worker process: consumes every queue and registers the recurring jobs.
 * Run separately from the API in production: node dist/jobs/worker.js
 */

import type {Worker} from 'bullmq';
import signale from 'signale';

import {apiKeyExpiryJob} from './api-key-expiry-processor.js';
import {apiRequestCleanupJob} from './api-request-cleanup-processor.js';
import {buildBackgroundIndexes} from './background-index-builder.js';
import {bulkContactJob} from './bulk-contact-processor.js';
import {campaignCancelCleanupJob} from './campaign-cancel-cleanup-processor.js';
import {campaignJob} from './campaign-processor.js';
import {campaignStatsSweepJob} from './campaign-stats-sweep-processor.js';
import {cardVerificationJob} from './card-verification-processor.js';
import {cardVerificationSweepJob} from './card-verification-sweep-processor.js';
import {contactFieldsJob} from './contact-fields-processor.js';
import {domainVerificationJob} from './domain-verification.js';
import {emailBodyCleanupJob} from './email-body-cleanup-processor.js';
import {emailJob} from './email-processor.js';
import {idempotencyKeyCleanupJob} from './idempotency-key-cleanup-processor.js';
import {importJob} from './import-processor.js';
import {inboundEmailJob} from './inbound-email-processor.js';
import {type AnyJobDefinition, registerSchedule, startWorker} from './job.js';
import {mcpCleanupJob} from './mcp-cleanup-processor.js';
import {meterJob} from './meter-processor.js';
import {scheduledEmailSweepJob} from './scheduled-email-sweep-processor.js';
import {scheduledCampaignJob} from './scheduled-processor.js';
import {segmentCountJob} from './segment-count-processor.js';
import {snoozeSweepJob} from './snooze-sweep-processor.js';
import {workflowJob} from './workflow-processor-queue.js';

const jobs: AnyJobDefinition[] = [
  emailJob,
  inboundEmailJob,
  campaignJob,
  campaignCancelCleanupJob,
  campaignStatsSweepJob,
  scheduledCampaignJob,
  scheduledEmailSweepJob,
  workflowJob,
  importJob,
  bulkContactJob,
  contactFieldsJob,
  snoozeSweepJob,
  segmentCountJob,
  domainVerificationJob,
  meterJob,
  cardVerificationJob,
  cardVerificationSweepJob,
  apiKeyExpiryJob,
  apiRequestCleanupJob,
  idempotencyKeyCleanupJob,
  emailBodyCleanupJob,
  mcpCleanupJob,
];

const workers: Worker[] = [];

async function start() {
  for (const job of jobs) {
    workers.push(await startWorker(job));
  }
  signale.success(`[WORKER] Started ${workers.length} workers`);

  // Each schedule on its own, so one failure cannot leave the others unregistered
  for (const job of jobs.filter(j => j.schedule)) {
    try {
      await registerSchedule(job);
      signale.info(`[WORKER] Scheduled ${job.queue.name} (${job.schedule})`);
    } catch (error) {
      signale.error(`[WORKER] Failed to schedule ${job.queue.name}:`, error);
    }
  }

  // Not awaited: index builds can take a long time and must not hold up job processing
  void buildBackgroundIndexes();
}

async function stop(exitCode: number) {
  await Promise.allSettled(workers.map(worker => worker.close()));
  signale.info('[WORKER] All workers stopped');
  process.exit(exitCode);
}

process.on('SIGINT', () => void stop(0));
process.on('SIGTERM', () => void stop(0));

// A crash exits non-zero so the supervisor restarts the process instead of treating it as a stop
process.on('uncaughtException', error => {
  signale.error('[WORKER] Uncaught exception:', error);
  void stop(1);
});
process.on('unhandledRejection', reason => {
  signale.error('[WORKER] Unhandled rejection:', reason);
  void stop(1);
});

start().catch(error => {
  signale.error('[WORKER] Failed to start workers:', error);
  process.exit(1);
});
