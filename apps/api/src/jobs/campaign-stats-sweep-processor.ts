/**
 * Background Job: Campaign Stats Reconcile Sweep
 *
 * A campaign's engagement counters are materialized on the campaign row, and the stats endpoint
 * reads them without recomputing. They are written at finalization -- but most of the events they
 * count arrive after that: deliveries trail the last recipient by seconds, opens and clicks by
 * hours or days. Without a reconcile, every campaign would under-report engagement.
 *
 * The webhook adds the campaign to a Redis set as each event lands (see
 * `CampaignService.markStatsDirty`) and this sweep drains it, recounting each campaign once per
 * run. Recounting rather than incrementing is the point: SES delivers notifications at least
 * once, so an increment has to be guarded against replays and still loses anything dropped, while
 * a count of the email rows is correct however many times the event arrived.
 */

import signale from 'signale';

import {CampaignService} from '../services/CampaignService.js';

import {defineJob} from './job.js';
import {campaignStatsSweepQueue} from './queues.js';

/**
 * Campaigns reconciled per run. Each one is a grouped index scan over its emails, so the bound is
 * what keeps a backlog -- several large sends finishing at once -- from turning one run into an
 * unbounded pass over the table. Anything left in the set is picked up by the next run two
 * minutes later, and the set is a set: a campaign that keeps drawing events is still one entry.
 */
const BATCH_SIZE = 200;

async function processSweep(): Promise<{reconciled: number}> {
  const reconciled = await CampaignService.sweepDirtyStats(BATCH_SIZE);

  if (reconciled > 0) {
    signale.info(`[CAMPAIGN-STATS-SWEEP] Reconciled counters for ${reconciled} campaign(s)`);
  }

  return {reconciled};
}

export const campaignStatsSweepJob = defineJob({
  queue: campaignStatsSweepQueue,
  process: processSweep,
  // One sweep at a time. Two concurrent runs would each pop a slice of the same set and
  // recount campaigns in parallel, which is harmless but pure duplicated scanning.
  settings: {concurrency: 1},
  schedule: '*/2 * * * *',
});
