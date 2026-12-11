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
    const {campaignId, batchNumber, offset, limit, cursor} = job.data;

    signale.info(`[CAMPAIGN] Processing batch ${batchNumber} for campaign ${campaignId}`);
    await CampaignService.processBatch(campaignId, batchNumber, offset, limit, cursor);
  },
  settings: {concurrency: 5},
});
