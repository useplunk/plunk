import type {
  BulkContactActionResult,
  BulkContactActionSelector,
  ContactImportResult,
  ContactJobStatus,
} from '@plunk/types';
import {EmailSourceType} from '@plunk/db';
import type {Job, Queue} from 'bullmq';
import signale from 'signale';

import type {BulkContactActionJobData, CampaignBatchJobData, CardVerificationJobData, ContactImportJobData, InboundEmailJobData, MeterEventJobData, ScheduledCampaignJobData, SendEmailJobData, WorkflowStepJobData} from '../jobs/jobData.js';
import {
  bulkContactQueue,
  campaignCancelCleanupQueue,
  campaignQueue,
  cardVerificationQueue,
  emailQueue,
  importQueue,
  inboundEmailQueue,
  meterQueue,
  scheduledQueue,
  workflowQueue,
} from '../jobs/queues.js';


function emailPriorityFor(sourceType: EmailSourceType): number {
  switch (sourceType) {
    case EmailSourceType.TRANSACTIONAL:
      return 1;
    case EmailSourceType.WORKFLOW:
      return 5;
    case EmailSourceType.CAMPAIGN:
      return 10;
    default:
      return 5;
  }
}

/**
 * The job of a queue whose data is scoped to a project, or null when it does not exist or
 * belongs to another project.
 */
async function ownedJobStatus<Result>(
  queue: Queue,
  jobId: string,
  projectId: string,
): Promise<(ContactJobStatus<Result> & {data: unknown}) | null> {
  const job = await queue.getJob(jobId);

  if (!job || job.data.projectId !== projectId) {
    return null;
  }

  return {
    id: job.id,
    state: await job.getState(),
    progress: Number(job.progress),
    result: job.returnvalue,
    data: job.data,
    failedReason: job.failedReason,
  };
}

export class QueueService {
  /**
   * Add email to queue for sending.
   *
   * Transactional emails jump the queue ahead of workflow and campaign sends
   * via BullMQ's priority (lower number = higher precedence). This prevents
   * latency-sensitive sends (login codes, password resets) from queuing behind
   * large campaign bursts on the shared `email` queue.
   */
  public static async queueEmail(
    emailId: string,
    sourceType: EmailSourceType,
    delay?: number,
  ): Promise<Job<SendEmailJobData>> {
    return emailQueue.add(
      'send-email',
      {emailId},
      {
        delay,
        jobId: `email-${emailId}`,
        priority: emailPriorityFor(sourceType),
      },
    );
  }

  /**
   * Move a scheduled email's job to its new time. The job normally still waits in the delayed
   * set. If it is gone or can no longer be moved, a fresh one is added under a new id, since
   * BullMQ ignores an add whose id it still remembers; whichever job fires at the wrong time
   * finds the email not yet due and does nothing.
   */
  public static async rescheduleEmail(emailId: string, delay: number): Promise<void> {
    const job = await emailQueue.getJob(`email-${emailId}`);

    try {
      if (job && (await job.isDelayed())) {
        await job.changeDelay(delay);
        return;
      }
    } catch (error) {
      signale.warn(`[QUEUE] Could not move the job of email ${emailId}, adding a new one:`, error);
    }

    await emailQueue.add(
      'send-email',
      {emailId},
      {
        delay,
        jobId: `email-${emailId}-${Date.now()}`,
        priority: emailPriorityFor(EmailSourceType.TRANSACTIONAL),
      },
    );
  }

  /**
   * Drop the queued job of an email that will no longer be sent. Best effort: a job the
   * worker has just picked up cannot be removed, and finds the email no longer sendable.
   */
  public static async removeEmailJob(emailId: string): Promise<void> {
    try {
      const job = await emailQueue.getJob(`email-${emailId}`);

      if (job && ((await job.isDelayed()) || (await job.isWaiting()))) {
        await job.remove();
      }
    } catch (error) {
      signale.warn(`[QUEUE] Could not remove the job of email ${emailId}:`, error);
    }
  }

  /** Re-queue a scheduled email whose time has passed but whose job was lost */
  public static async requeueScheduledEmail(emailId: string): Promise<void> {
    await emailQueue.add(
      'send-email',
      {emailId},
      {
        jobId: `email-sweep-${emailId}`,
        priority: emailPriorityFor(EmailSourceType.TRANSACTIONAL),
      },
    );
  }

  public static async queueCampaignBatch(data: CampaignBatchJobData): Promise<Job<CampaignBatchJobData>> {
    // A job id BullMQ still holds (kept completed or failed jobs) makes `add` a silent no-op,
    // so the id names the send, not just the campaign
    return campaignQueue.add('process-batch', data, {
      jobId: `campaign-${data.campaignId}-${data.sendId ?? 0}-batch-${data.batchNumber}`,
    });
  }

  public static async queueWorkflowStep(
    executionId: string,
    stepId: string,
    delay?: number,
  ): Promise<Job<WorkflowStepJobData>> {
    return workflowQueue.add(
      'process-step',
      {executionId, stepId, type: 'process-step'},
      {
        delay,
        jobId: `workflow-${executionId}-${stepId}`,
      },
    );
  }

  /**
   * Queue the end of a DELAY step that has no step after it, so the execution completes
   * when the delay runs out instead of staying WAITING forever
   */
  public static async queueWorkflowDelayEnd(
    executionId: string,
    stepId: string,
    stepExecutionId: string,
    delayMs: number,
  ): Promise<Job<WorkflowStepJobData>> {
    return workflowQueue.add(
      'delay-end',
      {executionId, stepId, stepExecutionId, type: 'delay-end'},
      {
        delay: delayMs,
        jobId: `workflow-delay-end-${stepExecutionId}`,
      },
    );
  }

  /**
   * Queue a timeout handler for WAIT_FOR_EVENT steps
   */
  public static async queueWorkflowTimeout(
    executionId: string,
    stepId: string,
    stepExecutionId: string,
    timeoutMs: number,
  ): Promise<Job<WorkflowStepJobData>> {
    return workflowQueue.add(
      'timeout',
      {executionId, stepId, stepExecutionId, type: 'timeout'},
      {
        delay: timeoutMs,
        jobId: `workflow-timeout-${stepExecutionId}`,
      },
    );
  }

  public static async cancelWorkflowTimeout(stepExecutionId: string): Promise<void> {
    const jobId = `workflow-timeout-${stepExecutionId}`;
    const job = await workflowQueue.getJob(jobId);

    if (job) {
      await job.remove();
      signale.info(`[QUEUE] Cancelled timeout job ${jobId}`);
    }
  }

  public static async scheduleCampaign(campaignId: string, scheduledFor: Date): Promise<Job<ScheduledCampaignJobData>> {
    const delay = scheduledFor.getTime() - Date.now();

    // The id is fixed so `cancelScheduledCampaign` can find the job. A finished job kept under
    // it (an earlier schedule of this campaign that ran) would make `add` a silent no-op.
    const previous = await scheduledQueue.getJob(`scheduled-campaign-${campaignId}`);
    if (previous && ((await previous.isCompleted()) || (await previous.isFailed()))) {
      await previous.remove();
    }

    return scheduledQueue.add(
      'send-scheduled-campaign',
      {campaignId},
      {
        delay: Math.max(0, delay),
        jobId: `scheduled-campaign-${campaignId}`,
      },
    );
  }

  public static async cancelScheduledCampaign(campaignId: string): Promise<void> {
    const jobId = `scheduled-campaign-${campaignId}`;
    const job = await scheduledQueue.getJob(jobId);

    if (job) {
      await job.remove();
    }
  }

  /**
   * Queue the cleanup that returns a cancelled campaign to draft.
   *
   * The job id is derived from the campaign so that re-running `cancel` on a campaign
   * whose cleanup died mid-way -- the repair path -- re-uses the existing job instead
   * of starting a second one racing it over the same rows.
   */
  public static async queueCampaignCancelCleanup(
    campaignId: string,
    projectId: string,
    cancelledAt: Date,
  ): Promise<void> {
    await campaignCancelCleanupQueue.add(
      'cleanup',
      {campaignId, projectId, cancelledAt: cancelledAt.toISOString()},
      {jobId: `campaign-cancel-cleanup-${campaignId}`},
    );
  }

  public static async queueImport(
    projectId: string,
    csvData: string,
    filename: string,
  ): Promise<Job<ContactImportJobData>> {
    return importQueue.add(
      'import-contacts',
      {projectId, csvData, filename},
      {
        jobId: `import-${projectId}-${Date.now()}`,
      },
    );
  }

  /** Null when the job does not exist or belongs to another project */
  public static getImportJobStatus(jobId: string, projectId: string) {
    return ownedJobStatus<ContactImportResult>(importQueue, jobId, projectId);
  }

  /**
   * Queue a received email. The job id is the SNS message, so a redelivered notification is not
   * queued twice; the SES message id would not do, since every receipt rule that matches an email
   * sends a notification of its own.
   */
  public static async queueInboundEmail(
    notification: InboundEmailJobData['notification'],
    snsMessageId?: string,
  ): Promise<Job<InboundEmailJobData>> {
    return inboundEmailQueue.add(
      'record-inbound-email',
      {notification},
      {jobId: snsMessageId ? `inbound-${snsMessageId}` : undefined},
    );
  }

  public static async queueMeterEvent(
    customerId: string,
    value: number,
    idempotencyKey?: string,
  ): Promise<Job<MeterEventJobData>> {
    return meterQueue.add(
      'record-meter-event',
      {customerId, value, idempotencyKey},
      {
        jobId: idempotencyKey ? `meter-${idempotencyKey}` : undefined,
      },
    );
  }

  /**
   * Queue an off-session card verification charge, at activation or after a card change.
   *
   * jobId is derived from the attempt key so a redelivered webhook cannot enqueue a second
   * charge, backing up the Stripe-side idempotency key in the processor.
   */
  public static async queueCardVerification(
    data: CardVerificationJobData,
    jobId?: string,
  ): Promise<Job<CardVerificationJobData>> {
    return cardVerificationQueue.add('verify-card', data, {
      jobId: jobId ?? `card-verification-${data.attemptKey}`,
    });
  }

  public static async queueBulkContactAction(
    projectId: string,
    selector: BulkContactActionSelector,
    operation: 'subscribe' | 'unsubscribe' | 'delete',
  ): Promise<Job<BulkContactActionJobData>> {
    return bulkContactQueue.add(
      'bulk-contact-action',
      {projectId, operation, selector},
      {
        jobId: `bulk-${operation}-${projectId}-${Date.now()}`,
      },
    );
  }

  /** Null when the job does not exist or belongs to another project */
  public static getBulkActionJobStatus(jobId: string, projectId: string) {
    return ownedJobStatus<BulkContactActionResult>(bulkContactQueue, jobId, projectId);
  }
}
