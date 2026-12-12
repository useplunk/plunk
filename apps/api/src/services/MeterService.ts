import type {EmailSourceType} from '@plunk/db';
import signale from 'signale';

import {STRIPE_ENABLED} from '../app/constants.js';

import {BillingLimitService} from './BillingLimitService.js';
import {QueueService} from './QueueService.js';
import {SecurityService} from './SecurityService.js';

export interface Delivery {
  projectId: string;
  /** The project's Stripe customer; none on the free tier or without billing */
  customer: string | null;
  sourceType: EmailSourceType;
  /** From `emailUnits` */
  units: number;
  /** One per email, so a retried job is charged once */
  idempotencyKey: string;
  /** Counts towards the bounce and complaint rates: sent mail outside the mailbox simulator */
  countsForReputation: boolean;
}

export class MeterService {
  /**
   * Count an email that left (or arrived) for good: the billing limit's deletion-proof floor,
   * the reputation rates' sent counter, and the Stripe meter. Never throws: the email is
   * already out, and a retry must not send it again.
   */
  public static async recordDelivered(delivery: Delivery): Promise<void> {
    await BillingLimitService.recordSent(delivery.projectId, delivery.sourceType, delivery.units);

    if (delivery.countsForReputation) {
      await SecurityService.recordSent(delivery.projectId);
    }

    if (!STRIPE_ENABLED || !delivery.customer) {
      return;
    }

    try {
      await QueueService.queueMeterEvent(delivery.customer, delivery.units, delivery.idempotencyKey);
    } catch (error) {
      signale.error(
        `[METER] Failed to enqueue ${delivery.units} unit(s) for ${delivery.customer} (${delivery.idempotencyKey}):`,
        error,
      );
    }
  }
}
