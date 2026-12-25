/**
 * Background Job: Email Processor
 * Processes individual emails from the queue (for all sources: transactional, campaign, workflow)
 *
 * This is the only send path; keep it that way rather than adding a second copy. The job body
 * is `processEmailJob`, outside the worker, so it can be called and tested without a queue.
 *
 * Scheduled transactional emails (`delivery.at`) arrive here as SCHEDULED when their delayed
 * job fires, or from the scheduled-email sweep when that job was lost.
 */
import {EMAIL_EVENTS} from '@plunk/types';

import {CampaignStatus, EmailStatus, type Prisma, TemplateType} from '@plunk/db';
import {isMailboxSimulatorAddress} from '@plunk/shared';
import signale from 'signale';

import type {SendEmailJobData} from './jobData.js';
import {
  EMAIL_RATE_LIMIT_PER_SECOND,
  EMAIL_WORKER_CONCURRENCY,
  EMAIL_WORKER_MAX_CONCURRENCY,
} from '../app/constants.js';
import {prisma} from '../database/prisma.js';
import {emailUnits} from '../services/BillingLimitService.js';
import {CampaignService} from '../services/CampaignService.js';
import {
  bodyHasListManagementLink,
  buildEmailHeaders,
  classifyEmail,
  senderOneClickUrl,
} from '../services/EmailHeaderService.js';
import {EmailService, resolveRecipient} from '../services/EmailService.js';
import {EventService} from '../services/EventService.js';
import {MeterService} from '../services/MeterService.js';
import {SecurityService} from '../services/SecurityService.js';
import {getSendingQuota, sendRaw, type SendRawResult} from '../services/SESService.js';
import {templateVariables} from '../services/templateVariables.js';
import {ThrottleService} from '../services/ThrottleService.js';
import {buildRawMessage, type MimeAttachment} from '../utils/mime.js';

import {defineJob} from './job.js';
import {emailQueue} from './queues.js';

/** A delayed job may fire a little before its time; within this, a scheduled email is due */
const SCHEDULE_TOLERANCE_MS = 5000;

/**
 * Determine the email sending rate limit (emails per second)
 * Priority: ENV variable > AWS SES quota > Safe default (14)
 */
async function getEmailRateLimit(): Promise<number> {
  const DEFAULT_RATE_LIMIT = 14; // AWS SES sandbox limit - safe default

  if (EMAIL_RATE_LIMIT_PER_SECOND !== undefined) {
    signale.info(`[EMAIL-PROCESSOR] Using rate limit from environment: ${EMAIL_RATE_LIMIT_PER_SECOND} emails/second`);
    return EMAIL_RATE_LIMIT_PER_SECOND;
  }

  signale.info('[EMAIL-PROCESSOR] Fetching rate limit from AWS SES...');
  const quota = await getSendingQuota();

  if (quota) {
    signale.info(
      `[EMAIL-PROCESSOR] AWS SES quota: ${quota.maxSendRate} emails/second (${quota.sentLast24Hours}/${quota.max24HourSend} emails sent today)`,
    );
    return quota.maxSendRate;
  }

  signale.warn(`[EMAIL-PROCESSOR] Failed to fetch AWS quota, using safe default: ${DEFAULT_RATE_LIMIT} emails/second`);
  return DEFAULT_RATE_LIMIT;
}

/**
 * Derive worker concurrency from the rate limit so a higher SES quota actually
 * translates into higher throughput. The mean job duration is ~0.5s (Prisma
 * reads + HTML compile + SES call + writes), so `rate * 0.5` gives ~2× headroom
 * over the per-second cap. Clamped to keep sandbox accounts useful and to
 * protect the Prisma pool on very large quotas.
 */
function deriveWorkerConcurrency(rateLimit: number): number {
  if (EMAIL_WORKER_CONCURRENCY !== undefined) {
    return EMAIL_WORKER_CONCURRENCY;
  }

  const TARGET_JOB_SECONDS = 0.5;
  const MIN_CONCURRENCY = 5;
  const derived = Math.ceil(rateLimit * TARGET_JOB_SECONDS);
  return Math.max(MIN_CONCURRENCY, Math.min(derived, EMAIL_WORKER_MAX_CONCURRENCY));
}

/**
 * How long an email may stay SENDING before the sweep gives up on it. SENDING only spans the
 * SES call and the write after it, so an email still there this long was cut off by a crash.
 */
export const INTERRUPTED_SEND_MS = 10 * 60 * 1000;

const POLICY_BLOCK_MESSAGE = 'This email could not be sent. The project has been disabled. Please contact support.';

function loadEmail(emailId: string) {
  return prisma.email.findUnique({
    where: {id: emailId},
    include: {
      contact: true,
      project: true,
      template: {select: {type: true, tracking: true}},
      campaign: {select: {type: true, status: true, tracking: true}},
    },
  });
}

type LoadedEmail = NonNullable<Awaited<ReturnType<typeof loadEmail>>>;

/**
 * Send one email. Exported so it can be tested without a queue; the worker below is a thin
 * wrapper around it.
 *
 * The email moves PENDING -> SENDING -> SENT, or to FAILED/CANCELLED. Everything that can be
 * slow or refuse (rendering, the phishing check, building the message) happens while it is
 * still PENDING, so SENDING covers only the hand-off to SES; once SENT, nothing that follows
 * can change that.
 */
export async function processEmailJob(emailId: string): Promise<void> {
  const email = await loadEmail(emailId);

  // A missing row is an expected outcome rather than an error: cancelling a
  // campaign before it sent anything deletes its unsent emails in the background,
  // and every job already queued for them arrives here to find nothing. Throwing
  // would put each one through three retries and into the failed set -- millions
  // of executions for a large campaign, burying real failures. There is nothing to
  // send and nothing to record, so the job is simply done.
  if (!email) {
    signale.warn(`[EMAIL-PROCESSOR] Email ${emailId} no longer exists, skipping`);
    return;
  }

  if (!(await admit(email))) {
    return;
  }

  let message: PreparedMessage;
  try {
    message = await prepare(email);
  } catch (error) {
    signale.error(`[EMAIL-PROCESSOR] Could not prepare email ${emailId}:`, error);
    await failEmail(email, errorMessage(error));
    throw error;
  }

  if (message.blocked) {
    signale.warn(
      `[EMAIL-PROCESSOR] Email ${emailId} blocked; project ${email.projectId} disabled for a policy violation`,
    );
    await failEmail(email, POLICY_BLOCK_MESSAGE);
    return;
  }

  // The claim decides which run hands the email to SES, so two jobs for one email cannot both send it
  const claimed = await prisma.email.updateMany({
    where: {id: emailId, status: EmailStatus.PENDING},
    data: {status: EmailStatus.SENDING},
  });

  if (claimed.count === 0) {
    return;
  }

  let accepted: SendRawResult;
  try {
    accepted = await sendRaw({
      raw: message.raw,
      source: email.from,
      destination: message.recipient,
      tracking: EmailService.resolveTracking({
        trackingMode: email.project.tracking,
        sourceType: email.sourceType,
        emailOverride: email.trackingOverride,
        campaignTracking: email.campaign?.tracking,
        templateTracking: email.template?.tracking,
      }),
      projectId: email.projectId,
    });
  } catch (error) {
    signale.error(`[EMAIL-PROCESSOR] Failed to send email ${emailId}:`, error);
    await failEmail(email, errorMessage(error));
    throw error;
  }

  await afterSent(email, message, accepted);
}

/**
 * Whether the email should go out now. Settles the ones that should not: a scheduled email
 * not yet due (left alone), one cancelled or already handled (left alone), and one whose
 * campaign stopped or whose project is disabled (failed).
 */
async function admit(email: LoadedEmail): Promise<boolean> {
  if (email.status === EmailStatus.SCHEDULED) {
    // Promote it only if it is still scheduled and due. A cancelled email, or one moved later
    // (whose own job is still waiting), leaves this job nothing to do. The update decides, so
    // the original job and a sweep job arriving together cannot both send it.
    const promoted = await prisma.email.updateMany({
      where: {
        id: email.id,
        status: EmailStatus.SCHEDULED,
        scheduledFor: {lte: new Date(Date.now() + SCHEDULE_TOLERANCE_MS)},
      },
      data: {status: EmailStatus.PENDING},
    });

    if (promoted.count === 0) {
      return false;
    }

    // The send was accepted while the contact was subscribed. A marketing template must not
    // reach someone who unsubscribed while it waited.
    if (email.template?.type === TemplateType.MARKETING && !email.contact.subscribed) {
      await prisma.email.update({
        where: {id: email.id},
        data: {status: EmailStatus.CANCELLED, error: 'Contact unsubscribed before the scheduled time'},
      });
      await ThrottleService.releaseForEmail(email.id);
      return false;
    }
  } else if (email.status !== EmailStatus.PENDING) {
    return false;
  }

  // A campaign that was cancelled (or reverted to draft) after this job was queued must not
  // keep sending: its batch chain stops on its own, but the per-email jobs it already queued
  // are here. FAILED rather than deleted keeps the row that `cancel` counts when it decides
  // whether the campaign is still reversible.
  if (email.campaign && email.campaign.status !== CampaignStatus.SENDING) {
    signale.warn(
      `[EMAIL-PROCESSOR] Campaign ${email.campaignId} is ${email.campaign.status}, skipping email ${email.id}`,
    );
    await failEmail(email, `Campaign ${email.campaign.status.toLowerCase()}`);
    return false;
  }

  if (email.project.disabled) {
    signale.warn(`[EMAIL-PROCESSOR] Project ${email.projectId} is disabled, cancelling email ${email.id}`);
    await failEmail(email, 'Project is disabled');
    return false;
  }

  return true;
}

interface PreparedMessage {
  raw: string;
  recipient: string;
  subject: string;
  /** The phishing check disabled the project; nothing may be sent */
  blocked: boolean;
}

/** Render the email and build the message SES gets. Throws when the message cannot be built. */
async function prepare(email: LoadedEmail): Promise<PreparedMessage> {
  const formatted = EmailService.format({
    subject: email.subject,
    body: email.body,
    data: templateVariables(email.contact, {sourceEmailId: email.id}),
  });

  // Decides both the unsubscribe footer and the standards-based headers below
  const emailClass = classifyEmail({
    sourceType: email.sourceType,
    templateType: email.template?.type,
    campaignType: email.campaign?.type,
  });

  // Only marketing emails get the Plunk unsubscribe footer
  const html = EmailService.compile({
    content: formatted.body,
    contact: email.contact,
    project: email.project,
    includeUnsubscribe: emailClass === 'marketing',
    sourceEmailId: email.id,
  });

  const phishingCheck = await SecurityService.checkEmailContent({
    project: email.project,
    fromEmail: email.from,
    recipientEmail: email.contact.email,
    templateSubject: email.subject,
    subject: formatted.subject,
    html,
  });

  if (phishingCheck.shouldDisable && phishingCheck.category !== 'legitimate') {
    await SecurityService.disableProjectForPhishing(email.projectId, phishingCheck.category, phishingCheck.finding);
    return {raw: '', recipient: '', subject: formatted.subject, blocked: true};
  }

  const {recipient, headers} = resolveRecipient(email.contact.email, email.headers);

  const raw = buildRawMessage({
    // The row keeps the address only; the name falls back to the project's
    from: {name: email.fromName || email.project.name, email: email.from},
    to: {name: email.toName ?? undefined, email: recipient},
    subject: formatted.subject,
    html,
    reply: email.replyTo || undefined,
    // Standards-based defaults for the email class, overridden by the caller's own headers
    headers: buildEmailHeaders({
      emailClass,
      isCampaign: email.campaignId != null,
      hasListManagementLink: bodyHasListManagementLink(html, email.contact.id),
      senderUnsubscribeUrl: senderOneClickUrl(html),
      unsubscribeId: email.contact.id,
      sourceEmailId: email.id,
      customHeaders: headers,
    }),
    attachments: email.attachments as MimeAttachment[] | null,
  });

  return {raw, recipient, subject: formatted.subject, blocked: false};
}

/**
 * Record the send and everything that follows from it. Never throws: SES has the message, so
 * a failure here must neither mark the email failed nor let a retry send it again.
 */
async function afterSent(
  email: LoadedEmail,
  message: PreparedMessage,
  {messageId, tracked}: SendRawResult,
): Promise<void> {
  const sentAt = new Date();
  // The address SES was given (the custom recipient when there is one) decides whether the
  // send was to the mailbox simulator, which AWS keeps out of its rates and so does Plunk
  const simulated = isMailboxSimulatorAddress(message.recipient);

  const settle = async (label: string, effect: () => Promise<unknown>) => {
    try {
      await effect();
    } catch (error) {
      signale.error(`[EMAIL-PROCESSOR] ${label} failed after email ${email.id} was sent:`, error);
    }
  };

  let marked = 0;
  await settle('Marking it sent', async () => {
    ({count: marked} = await prisma.email.updateMany({
      where: {id: email.id, status: EmailStatus.SENDING},
      data: {status: EmailStatus.SENT, sentAt, messageId, simulated, tracked},
    }));
  });

  // Not marked: the interrupted-send sweep already gave up on it, or the write failed. Either
  // way the counters and events below would describe a send the row does not show.
  if (marked === 0) {
    if (email.campaignId) {
      await settle('Finalizing the campaign', () => CampaignService.finalizeIfDone(email.campaignId!));
    }
    return;
  }

  // A throttled notification's window runs from when the recipient actually got it
  await settle('Anchoring the throttle', () => ThrottleService.anchorToSend(email.id, sentAt));

  if (email.campaignId) {
    await settle('Counting the campaign send', () => CampaignService.countCampaignSent(email.campaignId!, tracked));
  }

  await MeterService.recordDelivered({
    projectId: email.projectId,
    customer: email.project.customer,
    sourceType: email.sourceType,
    units: emailUnits(email.attachments as unknown[] | null),
    idempotencyKey: `email_${email.id}`,
    countsForReputation: !simulated,
  });

  // Starts workflows listening for it
  await settle('Tracking email.sent', () =>
    EventService.trackEvent(email.projectId, EMAIL_EVENTS.sent, email.contactId, email.id, {
      subject: message.subject,
      from: email.from,
      fromName: email.fromName,
      messageId,
      emailId: email.id,
      templateId: email.templateId,
      campaignId: email.campaignId,
      sourceType: email.sourceType,
      sentAt: sentAt.toISOString(),
    }),
  );

  if (email.campaignId) {
    await settle('Finalizing the campaign', () => CampaignService.finalizeIfDone(email.campaignId!));
  }
}

/**
 * Fail an email that has not been sent, with the reason the dashboard shows. It never reached
 * the recipient, so it must not hold back the next send of its notification; and a campaign
 * waiting on it may now be done.
 */
async function failEmail(
  email: {id: string; campaignId: string | null},
  error: string,
  only: Prisma.EmailWhereInput = {status: {in: [EmailStatus.PENDING, EmailStatus.SENDING]}},
): Promise<boolean> {
  const failed = await prisma.email.updateMany({
    where: {id: email.id, ...only},
    data: {status: EmailStatus.FAILED, error},
  });

  if (failed.count === 0) {
    return false;
  }

  await ThrottleService.releaseForEmail(email.id);

  if (email.campaignId) {
    await CampaignService.finalizeIfDone(email.campaignId);
  }

  return true;
}

/**
 * Fail emails left SENDING by a crash during the hand-off to SES. Whether SES accepted them is
 * unknown, so they are not sent again; the error says so. Run by the email sweep.
 */
export async function failInterruptedSends(): Promise<number> {
  const only: Prisma.EmailWhereInput = {
    status: EmailStatus.SENDING,
    updatedAt: {lt: new Date(Date.now() - INTERRUPTED_SEND_MS)},
  };

  const stuck = await prisma.email.findMany({where: only, select: {id: true, campaignId: true}, take: 1000});

  let failed = 0;
  for (const email of stuck) {
    if (
      await failEmail(email, 'Sending was interrupted before SES confirmed it; it may not have been delivered', only)
    ) {
      failed++;
    }
  }

  return failed;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unknown error';
}

export const emailJob = defineJob<SendEmailJobData>({
  queue: emailQueue,
  process: job => processEmailJob(job.data.emailId),
  settings: async () => {
    const rateLimit = await getEmailRateLimit();
    const concurrency = deriveWorkerConcurrency(rateLimit);
    signale.info(`[EMAIL] Worker concurrency: ${concurrency} (rate limit: ${rateLimit}/s)`);
    return {concurrency, limiter: {max: rateLimit, duration: 1000}};
  },
});
