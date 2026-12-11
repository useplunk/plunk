/**
 * Records Stripe billing meter events, retried by the queue until Stripe accepts them.
 */

import type {MeterEventJobData} from '@plunk/types';

import {STRIPE_METER_EVENT_NAME} from '../app/constants.js';
import {stripe} from '../app/stripe.js';

import {defineJob} from './job.js';
import {meterQueue} from './queues.js';

export const meterJob = defineJob<MeterEventJobData>({
  queue: meterQueue,
  process: async job => {
    if (!stripe) {
      return;
    }

    const {customerId, value, idempotencyKey} = job.data;

    await stripe.billing.meterEvents.create({
      event_name: STRIPE_METER_EVENT_NAME,
      payload: {stripe_customer_id: customerId, value: value.toString()},
      ...(idempotencyKey && {identifier: idempotencyKey}),
    });
  },
  // Stay well within Stripe's rate limits
  settings: {concurrency: 5, limiter: {max: 50, duration: 1000}},
});
