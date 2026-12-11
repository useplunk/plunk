/**
 * Runs the off-session activation charge that proves a card will accept the merchant-initiated
 * renewal a month later. Off the webhook thread because confirming a PaymentIntent can outlast
 * Stripe's webhook timeout, and a timeout would mean a redelivery — and a second charge.
 */

import type {CardVerificationJobData} from '@plunk/types';

import {CardVerificationService} from '../services/CardVerificationService.js';

import {defineJob} from './job.js';
import {cardVerificationQueue} from './queues.js';

export const cardVerificationJob = defineJob<CardVerificationJobData>({
  queue: cardVerificationQueue,
  process: job => CardVerificationService.verify(job.data),
  // Stay well within Stripe's rate limits
  settings: {concurrency: 5, limiter: {max: 20, duration: 1000}},
});
