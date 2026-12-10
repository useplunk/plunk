/**
 * Unified Queue Worker
 * Starts every queue processor
 *
 * This should be run as a separate process in production:
 * node dist/jobs/worker.js
 */

import {Worker} from 'bullmq';
import signale from 'signale';

import {createApiKeyExpiryWorker} from './api-key-expiry-processor.js';
import {createApiRequestCleanupWorker} from './api-request-cleanup-processor.js';
import {buildBackgroundIndexes} from './background-index-builder.js';
import {createIdempotencyKeyCleanupWorker} from './idempotency-key-cleanup-processor.js';
import {createBulkContactWorker} from './bulk-contact-processor.js';
import {createCampaignCancelCleanupWorker} from './campaign-cancel-cleanup-processor.js';
import {createCampaignWorker} from './campaign-processor.js';
import {createCardVerificationWorker} from './card-verification-processor.js';
import {createContactFieldsWorker} from './contact-fields-processor.js';
import {createCampaignStatsSweepWorker} from './campaign-stats-sweep-processor.js';
import {createScheduledEmailSweepWorker} from './scheduled-email-sweep-processor.js';
import {createSnoozeSweepWorker} from './snooze-sweep-processor.js';
import {createCardVerificationSweepWorker} from './card-verification-sweep-processor.js';
import {createDomainVerificationWorker} from './domain-verification-processor.js';
import {createEmailBodyCleanupWorker} from './email-body-cleanup-processor.js';
import {createEmailWorker} from './email-processor.js';
import {createImportWorker} from './import-processor.js';
import {createMeterWorker} from './meter-processor.js';
import {createScheduledCampaignWorker} from './scheduled-processor.js';
import {createSegmentCountWorker} from './segment-count-processor.js';
import {createWorkflowWorker} from './workflow-processor-queue.js';
import {ApiKeyService} from '../services/ApiKeyService.js';

const workers: {name: string; worker: Worker}[] = [];

async function startWorkers() {
  signale.info('[WORKER] Starting queue workers...');

  try {
    const emailWorker = await createEmailWorker();
    workers.push({name: 'email', worker: emailWorker});
    signale.success('[WORKER] Email worker started');

    const campaignWorker = createCampaignWorker();
    workers.push({name: 'campaign', worker: campaignWorker});
    signale.success('[WORKER] Campaign worker started');

    const campaignCancelCleanupWorker = createCampaignCancelCleanupWorker();
    workers.push({name: 'campaign-cancel-cleanup', worker: campaignCancelCleanupWorker});
    signale.success('[WORKER] Campaign cancel cleanup worker started');

    const campaignStatsSweepWorker = createCampaignStatsSweepWorker();
    workers.push({name: 'campaign-stats-sweep', worker: campaignStatsSweepWorker});
    signale.success('[WORKER] Campaign stats sweep worker started');

    const snoozeSweepWorker = createSnoozeSweepWorker();
    workers.push({name: 'snooze-sweep', worker: snoozeSweepWorker});
    signale.success('[WORKER] Snooze sweep worker started');

    const scheduledEmailSweepWorker = createScheduledEmailSweepWorker();
    workers.push({name: 'scheduled-email-sweep', worker: scheduledEmailSweepWorker});
    signale.success('[WORKER] Scheduled email sweep worker started');

    const scheduledWorker = createScheduledCampaignWorker();
    workers.push({name: 'scheduled', worker: scheduledWorker});
    signale.success('[WORKER] Scheduled campaign worker started');

    const workflowWorker = createWorkflowWorker();
    workers.push({name: 'workflow', worker: workflowWorker});
    signale.success('[WORKER] Workflow worker started');

    const importWorker = createImportWorker();
    workers.push({name: 'import', worker: importWorker});
    signale.success('[WORKER] Import worker started');

    const bulkContactWorker = createBulkContactWorker();
    workers.push({name: 'bulk-contact-actions', worker: bulkContactWorker});
    signale.success('[WORKER] Bulk contact action worker started');

    const segmentCountWorker = createSegmentCountWorker();
    workers.push({name: 'segment-count', worker: segmentCountWorker});
    signale.success('[WORKER] Segment count worker started');

    const contactFieldsWorker = createContactFieldsWorker();
    workers.push({name: 'contact-fields', worker: contactFieldsWorker});
    signale.success('[WORKER] Contact fields worker started');

    const domainVerificationWorker = createDomainVerificationWorker();
    workers.push({name: 'domain-verification', worker: domainVerificationWorker});
    signale.success('[WORKER] Domain verification worker started');

    const apiRequestCleanupWorker = createApiRequestCleanupWorker();
    workers.push({name: 'api-request-cleanup', worker: apiRequestCleanupWorker});
    signale.success('[WORKER] API request cleanup worker started');

    const idempotencyKeyCleanupWorker = createIdempotencyKeyCleanupWorker();
    workers.push({name: 'idempotency-key-cleanup', worker: idempotencyKeyCleanupWorker});
    signale.success('[WORKER] Idempotency key cleanup worker started');

    const emailBodyCleanupWorker = createEmailBodyCleanupWorker();
    workers.push({name: 'email-body-cleanup', worker: emailBodyCleanupWorker});
    signale.success('[WORKER] Email body cleanup worker started');

    const meterWorker = createMeterWorker();
    workers.push({name: 'meter', worker: meterWorker});
    signale.success('[WORKER] Meter worker started');

    const cardVerificationWorker = createCardVerificationWorker();
    workers.push({name: 'card-verification', worker: cardVerificationWorker});
    signale.success('[WORKER] Card verification worker started');

    const cardVerificationSweepWorker = createCardVerificationSweepWorker();
    workers.push({name: 'card-verification-sweep', worker: cardVerificationSweepWorker});
    signale.success('[WORKER] Card verification sweep worker started');

    const apiKeyExpiryWorker = createApiKeyExpiryWorker();
    workers.push({name: 'api-key-expiry', worker: apiKeyExpiryWorker});
    signale.success('[WORKER] API key expiry worker started');

    signale.success('[WORKER] All workers started successfully');

    // Not awaited: index builds can take a long time and must not hold up job processing
    void buildBackgroundIndexes();

    // Release A: catch secrets regenerated on an old container while this release rolled out.
    // Idempotent, so running it on every worker boot is safe. Remove with projects.secret.
    void ApiKeyService.reconcileLegacySecrets()
      .then(({revoked, inserted}) => {
        if (revoked || inserted) {
          signale.info(`[API-KEYS] Legacy secret check: revoked ${revoked} stale key(s), added ${inserted}`);
        }
      })
      .catch(error => signale.error('[API-KEYS] Legacy secret check failed, will retry on next boot:', error));
  } catch (error) {
    signale.error('[WORKER] Failed to start workers:', error);
    process.exit(1);
  }
}

async function stopWorkers() {
  signale.info('[WORKER] Stopping workers...');

  for (const {name, worker} of workers) {
    try {
      await worker.close();
      signale.info(`[WORKER] ${name} worker stopped`);
    } catch (error) {
      signale.error(`[WORKER] Error stopping ${name} worker:`, error);
    }
  }

  signale.success('[WORKER] All workers stopped');
  process.exit(0);
}

process.on('SIGINT', () => {
  signale.info('[WORKER] Received SIGINT, shutting down gracefully...');
  void stopWorkers();
});

process.on('SIGTERM', () => {
  signale.info('[WORKER] Received SIGTERM, shutting down gracefully...');
  void stopWorkers();
});

process.on('uncaughtException', error => {
  signale.error('[WORKER] Uncaught exception:', error);
  void stopWorkers();
});

process.on('unhandledRejection', (reason, promise) => {
  signale.error('[WORKER] Unhandled rejection at:', promise, 'reason:', reason);
  void stopWorkers();
});

void startWorkers();
