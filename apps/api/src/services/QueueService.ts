import {CampaignStatus, EmailSourceType, EmailStatus, WorkflowExecutionStatus} from '@plunk/db';
import type {Job, Queue} from 'bullmq';
import signale from 'signale';
import type {
  BulkContactActionJobData,
  BulkContactActionSelector,
  CampaignBatchJobData,
  CardVerificationJobData,
  ContactImportJobData,
  MeterEventJobData,
  ScheduledCampaignJobData,
  SendEmailJobData,
  WorkflowStepJobData,
} from '@plunk/types';

import {prisma} from '../database/prisma.js';
import {
  bulkContactQueue,
  campaignCancelCleanupQueue,
  campaignQueue,
  cardVerificationQueue,
  emailQueue,
  importQueue,
  meterQueue,
  scheduledQueue,
  workflowQueue,
} from '../jobs/queues.js';

import {ThrottleService} from './ThrottleService.js';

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
async function ownedJobStatus<T extends {projectId: string}>(queue: Queue<T>, jobId: string, projectId: string) {
  const job = await queue.getJob(jobId);

  if (!job || job.data.projectId !== projectId) {
    return null;
  }

  return {
    id: job.id,
    state: await job.getState(),
    progress: job.progress,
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
    return campaignQueue.add('process-batch', data, {
      jobId: `campaign-${data.campaignId}-batch-${data.batchNumber}`,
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
    return ownedJobStatus(importQueue, jobId, projectId);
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
    return ownedJobStatus(bulkContactQueue, jobId, projectId);
  }

  /**
   * Cancel all pending jobs for a specific project
   * This should be called when a project is disabled
   */
  public static async cancelAllProjectJobs(projectId: string): Promise<void> {
    signale.info(`[QUEUE] Cancelling all pending jobs for project ${projectId}`);

    // Cancel all scheduled campaigns for this project. A disable is final for what was planned:
    // re-enabling the project must not send them, so the campaign itself is cancelled, not only its job
    const scheduledCampaigns = await prisma.campaign.findMany({
      where: {projectId, status: CampaignStatus.SCHEDULED},
      select: {id: true},
    });

    if (scheduledCampaigns.length > 0) {
      await prisma.campaign.updateMany({
        where: {id: {in: scheduledCampaigns.map(c => c.id)}, status: CampaignStatus.SCHEDULED},
        data: {status: CampaignStatus.CANCELLED},
      });

      for (const campaign of scheduledCampaigns) {
        await this.cancelScheduledCampaign(campaign.id);
      }

      signale.info(`[QUEUE] Cancelled ${scheduledCampaigns.length} scheduled campaigns for project ${projectId}`);
    }

    // Cancel scheduled transactional emails (`delivery.at`) for the same reason, and release
    // the throttle claims they held. Their queued jobs find them CANCELLED and do nothing.
    const scheduledEmails = await prisma.email.findMany({
      where: {projectId, status: EmailStatus.SCHEDULED},
      select: {id: true},
    });

    if (scheduledEmails.length > 0) {
      const ids = scheduledEmails.map(e => e.id);

      await prisma.email.updateMany({
        where: {id: {in: ids}, status: EmailStatus.SCHEDULED},
        data: {status: EmailStatus.CANCELLED, error: 'Project is disabled'},
      });
      await ThrottleService.releaseForEmails(ids);

      signale.info(`[QUEUE] Cancelled ${ids.length} scheduled emails for project ${projectId}`);
    }

    const pendingEmails = await emailQueue.getJobs(['waiting', 'delayed']);
    for (const job of pendingEmails) {
      const email = await prisma.email.findUnique({
        where: {id: job.data.emailId},
        select: {projectId: true},
      });

      if (email?.projectId === projectId) {
        await job.remove();
        signale.info(`[QUEUE] Removed email job ${job.id}`);
      }
    }

    const campaignBatches = await campaignQueue.getJobs(['waiting', 'delayed']);
    for (const job of campaignBatches) {
      const campaign = await prisma.campaign.findUnique({
        where: {id: job.data.campaignId},
        select: {projectId: true},
      });

      if (campaign?.projectId === projectId) {
        await job.remove();
        signale.info(`[QUEUE] Removed campaign batch job ${job.id}`);
      }
    }

    // Cancel every workflow execution still in progress: removing their queued jobs alone would leave
    // them WAITING forever, and re-enabling the project must not resume them either. Jobs still queued for
    // them stay in Redis and do nothing when they fire, since the engine never moves a cancelled execution on.
    const cancelledExecutions = await prisma.workflowExecution.updateMany({
      where: {
        workflow: {projectId},
        status: {in: [WorkflowExecutionStatus.RUNNING, WorkflowExecutionStatus.WAITING]},
      },
      data: {
        status: WorkflowExecutionStatus.CANCELLED,
        completedAt: new Date(),
        exitReason: 'Project disabled',
      },
    });

    if (cancelledExecutions.count > 0) {
      signale.info(`[QUEUE] Cancelled ${cancelledExecutions.count} workflow executions for project ${projectId}`);
    }

    // Mark every still-PENDING email for this project as FAILED. We just stripped
    // their queue jobs, so without this they'd sit as PENDING forever and any
    // campaign waiting on them would stay stuck in SENDING.
    const failed = await prisma.email.updateMany({
      where: {projectId, status: EmailStatus.PENDING},
      data: {status: EmailStatus.FAILED, error: 'Project is disabled'},
    });

    if (failed.count > 0) {
      signale.info(`[QUEUE] Marked ${failed.count} pending emails as failed for project ${projectId}`);
    }

    // Finalize any in-flight campaigns. With the orphaned PENDING emails now FAILED
    // (terminal), the campaign can move to SENT with a partial sentCount instead of
    // staying stuck in SENDING. Reconcile totalRecipients first since the batch
    // chain may have been cut short.
    const sendingCampaigns = await prisma.campaign.findMany({
      where: {projectId, status: CampaignStatus.SENDING},
      select: {id: true},
    });

    if (sendingCampaigns.length > 0) {
      const {CampaignService} = await import('./CampaignService.js');
      for (const campaign of sendingCampaigns) {
        const actualEmailCount = await prisma.email.count({where: {campaignId: campaign.id}});
        await prisma.campaign.update({
          where: {id: campaign.id},
          data: {totalRecipients: actualEmailCount},
        });
        await CampaignService.finalizeIfDone(campaign.id);
      }
    }

    signale.info(`[QUEUE] Finished cancelling jobs for project ${projectId}`);
  }
}
