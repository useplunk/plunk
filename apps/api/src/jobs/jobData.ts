import type {BulkContactActionResult, BulkContactActionSelector} from '@plunk/types';

import type {SesInbound} from '../services/SesEventService.js';

/**
 * Job data for verifying that a card accepts merchant-initiated charges
 * Used by: cardVerificationQueue worker
 */
export interface CardVerificationJobData {
  projectId: string;
  customerId: string;
  /** Currency of the subscription, so the validation charge matches what they were quoted */
  currency: string;
  /**
   * Derives the Stripe idempotency keys for the charge and its credit: the checkout session id
   * at activation, or the payment method id when the customer changes card.
   */
  attemptKey: string;
  /** Card to test. Pinned rather than read at run time, so a later card change cannot swap it. */
  paymentMethodId?: string;
  /** Promo code typed at checkout, applied as credit only once verification succeeds */
  promoCode?: string;
}

/**
 * Job data for processing a batch of campaign recipients
 * Used by: campaignQueue worker
 */
export interface CampaignBatchJobData {
  campaignId: string;
  batchNumber: number;
  /**
   * The send this batch belongs to (the campaign's sentAt, in ms), so a campaign sent again
   * after a cancel gets job ids of its own. Missing on jobs queued before it existed.
   */
  sendId?: number;
  limit: number;
  cursor?: string;
}

/**
 * Job data for sending a scheduled campaign
 * Used by: scheduledQueue worker
 */
export interface ScheduledCampaignJobData {
  campaignId: string;
}

/**
 * Job data for clearing the unsent emails of a cancelled campaign
 * Used by: campaignCancelCleanupQueue worker
 *
 * A campaign cancelled before anything reached a recipient returns to DRAFT, which
 * means discarding the `Email` rows `processBatch` had already created -- up to one
 * per recipient. At campaign scale that is far too much to delete in the request, so
 * the campaign is held at CANCELLED and the worker flips it to DRAFT once the rows
 * are gone. Holding it there is deliberate: `send` rejects a CANCELLED campaign, so
 * the user cannot start a second send whose fresh rows would be mixed in with the
 * ones still being deleted.
 */
export interface CampaignCancelCleanupJobData {
  campaignId: string;
  projectId: string;
  /**
   * Only rows created at or before this instant are removed, so a send started after
   * the campaign is back in DRAFT can never have its own emails deleted by a cleanup
   * that is still draining.
   */
  cancelledAt: string;
}

/**
 * Job data for sending a single email
 * Used by: emailQueue worker
 */
export interface SendEmailJobData {
  emailId: string;
}

/**
 * Job data for recording a received email
 * Used by: inboundEmailQueue worker
 */
export interface InboundEmailJobData {
  notification: SesInbound;
}

/**
 * Job data for recording a Stripe meter event
 * Used by: meterQueue worker
 */
export interface MeterEventJobData {
  customerId: string;
  value: number;
  idempotencyKey?: string;
}

/**
 * Job data for importing contacts from CSV
 * Used by: importQueue worker
 */
export interface ContactImportJobData {
  projectId: string;
  csvData: string; // Base64 encoded CSV content
  filename: string;
}

/**
 * Job data for bulk contact actions (subscribe, unsubscribe, delete)
 * Used by: bulkContactQueue worker
 */
export interface BulkContactActionJobData {
  projectId: string;
  operation: BulkContactActionResult['operation'];
  selector: BulkContactActionSelector;
}

/**
 * Job data for measuring the coverage and type of a project's custom contact fields
 * Used by: contactFieldsQueue worker
 */
export interface ContactFieldsJobData {
  projectId: string;
}

/**
 * Job data for executing a workflow step
 * Used by: workflowQueue worker
 */
export interface WorkflowStepJobData {
  executionId: string;
  stepId: string;
  type?: 'process-step' | 'timeout' | 'delay-end';
  stepExecutionId?: string; // For timeout jobs, reference to the step execution
}
