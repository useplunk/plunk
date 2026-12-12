/**
 * Processes campaign batches: creates and queues an email for each contact in the batch.
 */

import type {CampaignBatchJobData} from '@plunk/types';
import signale from 'signale';

import {CampaignService} from '../services/CampaignService.js';

import {defineJob} from './job.js';
import {campaignQueue} from './queues.js';

export const campaignJob = defineJob<CampaignBatchJobData>({
  queue: campaignQueue,
  process: async job => {
    signale.info(`[CAMPAIGN] Processing batch ${job.data.batchNumber} for campaign ${job.data.campaignId}`);
    await CampaignService.processBatch(job.data);
  },
  settings: {concurrency: 5},
});
