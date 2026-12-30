/**
 * Records received emails, retried by the queue until the content could be read and stored.
 */

import {SesEventService} from '../services/SesEventService.js';

import {defineJob} from './job.js';
import type {InboundEmailJobData} from './jobData.js';
import {inboundEmailQueue} from './queues.js';

export const inboundEmailJob = defineJob<InboundEmailJobData>({
  queue: inboundEmailQueue,
  process: job => SesEventService.receive(job.data.notification),
  settings: {concurrency: 5},
});
