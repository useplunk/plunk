import {createHash} from 'node:crypto';
import {Readable} from 'node:stream';

import type {Contact, Email, Prisma, Project} from '@plunk/db';
import {EmailSourceType, EmailStatus} from '@plunk/db';
import {isMailboxSimulatorAddress, maxAttachmentSizeMb, normalizeDomain} from '@plunk/shared';
import {EMAIL_EVENTS, SES_ACCOUNT_SUPPRESSION, type BounceDetails, type EmailEventBase, type ReceivedAttachment} from '@plunk/types';
import {MailParser} from 'mailparser';
import sanitizeHtml from 'sanitize-html';
import signale from 'signale';

import {API_URI} from '../app/constants.js';
import {toPrismaJson} from '../database/json.js';
import {prisma} from '../database/prisma.js';
import type {MimeAttachment} from '../utils/mime.js';

import {BillingLimitService, emailUnits} from './BillingLimitService.js';
import {CampaignService} from './CampaignService.js';
import {ContactService} from './ContactService.js';
import {EventService} from './EventService.js';
import {InboundMailStore, type StoredMail} from './InboundMailStore.js';
import {MeterService} from './MeterService.js';
import {NtfyService} from './NtfyService.js';
import {SecurityService} from './SecurityService.js';
import {SES_PROJECT_TAG} from './SESService.js';

/**
 * How much a status is allowed to outrank the one already on the row.
 *
 * SES publishes its events through SNS, which makes no ordering guarantee, so this handler
 * sees them in an arbitrary order. Without a precedence the last event to arrive wins, and
 * "opened, then reported as spam" -- the ordinary way a complaint happens -- lands as often
 * as not in the order that leaves the row reading OPENED with `complainedAt` set. Measured
 * on production data, that was one complaint in five.
 *
 * Complaints outrank bounces because a recipient who reported the mail is the more useful
 * fact about that email, and because the pair is close to impossible anyway: an address
 * that hard-bounced never received anything to report.
 *
 * Statuses not listed here (PENDING, SENDING, FAILED, RECEIVED) are outside this handler's
 * concern; it is only ever called with the five SES event outcomes.
 */
const STATUS_RANK: Partial<Record<EmailStatus, number>> = {
  [EmailStatus.SENT]: 1,
  [EmailStatus.DELIVERED]: 2,
  [EmailStatus.OPENED]: 3,
  [EmailStatus.CLICKED]: 4,
  [EmailStatus.BOUNCED]: 5,
  [EmailStatus.COMPLAINED]: 6,
};

/**
 * The status to write, or `undefined` to leave the column as it is.
 *
 * Undefined rather than the current value so the caller can hand the result straight to
 * Prisma, which reads `undefined` as "don't touch this column" and so never writes a
 * no-op update.
 */
export function nextStatus(current: EmailStatus, incoming?: EmailStatus): EmailStatus | undefined {
  if (!incoming) {
    return undefined;
  }

  // An unranked current status (PENDING, SENDING, FAILED) is always superseded by a real
  // SES outcome: those mean "we have heard nothing back yet", and now we have.
  const currentRank = STATUS_RANK[current] ?? 0;
  const incomingRank = STATUS_RANK[incoming] ?? 0;

  return incomingRank >= currentRank ? incoming : undefined;
}

/**
 * Whether SES judged an Open to be made by software rather than a person. Mail providers fetch
 * the tracking pixel on their own -- Gmail's servers do it on delivery, whether or not anyone
 * reads the email -- and SES marks those fetches `isBotEvent: "Likely"`. Measured, Gmail's own
 * fetch was "Likely" and every real open was "Unlikely", including one seconds after delivery
 * and Apple Mail's proxy. An Open without the mark counts, as every Open did before SES added it.
 */
export function isAutomaticOpen(open?: {isBotEvent?: unknown} | null): boolean {
  return open?.isBotEvent === 'Likely';
}

/** A field of the SES payload, kept only when it is the string SES documents it as. */
function sesString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

/** An SES event notification, as far as this handler reads it. Every field is untrusted. */
interface SesEvent {
  eventType?: unknown;
  mail?: {messageId?: unknown; tags?: unknown; destination?: unknown};
  bounce?: {
    bounceType?: unknown;
    bounceSubType?: unknown;
    feedbackId?: unknown;
    bouncedRecipients?: {diagnosticCode?: unknown}[];
  };
  complaint?: Record<string, unknown>;
  open?: {isBotEvent?: unknown};
  click?: {link?: unknown};
}

/**
 * An SES inbound (receiving) notification. What the receipt rule does with the email decides where
 * its content is: "Publish to SNS" puts it in `content` (AWS bounces anything over 150 KB),
 * "Deliver to S3" names the object in `receipt.action` (up to 40 MB). Both are supported.
 */
export interface SesInbound {
  content?: unknown;
  mail?: {
    source?: string;
    messageId?: string;
    timestamp?: string;
    commonHeaders?: {from?: string[]; subject?: string};
  };
  receipt?: {
    recipients?: unknown[];
    action?: {type?: string; encoding?: string; bucketName?: string; objectKey?: string};
    processingTimeMillis?: number;
    spamVerdict?: {status?: string};
    virusVerdict?: {status?: string};
    spfVerdict?: {status?: string};
    dkimVerdict?: {status?: string};
    dmarcVerdict?: {status?: string};
  };
}

/**
 * What an SES event means for Plunk, decided once and used both for the email row and for a
 * bounce or complaint whose row is already gone.
 *
 * - `accountSuppression`: SES dropped the message because the address is on the account-level
 *   suppression list. Every Plunk project sends through one SES account, so once an address
 *   lands there -- one real spam report or hard bounce, in any project -- SES refuses each later
 *   message to it and publishes a Bounce or Complaint with this subtype. Nothing was delivered
 *   and the recipient did nothing, so it is neither a new bounce nor a new complaint.
 * - A bounce is `permanent`, `transient` (out-of-office, mailbox full: tracked only) or `unknown`
 *   (suppressed like a permanent one, but never counted, since it is the one case where we guess).
 */
type SesOutcome =
  | {kind: 'delivery'}
  | {kind: 'open'; automatic: boolean}
  | {kind: 'click'; link: unknown}
  | {kind: 'bounce'; permanence: 'permanent' | 'transient' | 'unknown'; bounceType: unknown; details: BounceDetails}
  | {kind: 'complaint'}
  | {kind: 'accountSuppression'; event: 'Bounce' | 'Complaint'; subType: unknown}
  | {kind: 'unknown'};

function classify(event: SesEvent): SesOutcome {
  const subType =
    event.eventType === 'Bounce'
      ? event.bounce?.bounceSubType
      : event.eventType === 'Complaint'
        ? event.complaint?.complaintSubType
        : undefined;

  if (subType === SES_ACCOUNT_SUPPRESSION) {
    return {kind: 'accountSuppression', event: event.eventType as 'Bounce' | 'Complaint', subType};
  }

  switch (event.eventType) {
    case 'Delivery':
      return {kind: 'delivery'};
    case 'Open':
      return {kind: 'open', automatic: isAutomaticOpen(event.open)};
    case 'Click':
      return {kind: 'click', link: event.click?.link};
    case 'Bounce': {
      const bounceType = event.bounce?.bounceType;
      return {
        kind: 'bounce',
        permanence: bounceType === 'Permanent' ? 'permanent' : bounceType === 'Transient' ? 'transient' : 'unknown',
        bounceType,
        details: {
          bounceSubType: sesString(event.bounce?.bounceSubType),
          diagnosticCode: sesString(event.bounce?.bouncedRecipients?.[0]?.diagnosticCode),
          feedbackId: sesString(event.bounce?.feedbackId),
        },
      };
    }
    case 'Complaint':
      return {kind: 'complaint'};
    default:
      return {kind: 'unknown'};
  }
}

/** The reputation metric an outcome counts toward, if any: permanent bounces and complaints only. */
function reputationMetric(outcome: SesOutcome): 'bounce' | 'complaint' | null {
  if (outcome.kind === 'bounce' && outcome.permanence === 'permanent') return 'bounce';
  if (outcome.kind === 'complaint') return 'complaint';
  return null;
}

/**
 * The longest body kept, in characters. Attachments are not part of it, so real emails stay far
 * below; without a cap one 40 MB text part would be sanitized and stored twice (email and event).
 */
const MAX_BODY_LENGTH = 2_000_000;

/** The most files kept of one email. More than any real email has; it bounds the event that lists them. */
const MAX_ATTACHMENTS = 100;

/** A file of a received email. Without `content` when it was over the limit and only counted. */
interface ParsedAttachment {
  filename: string;
  contentType: string;
  contentId: string | null;
  size: number;
  content?: Buffer;
}

interface ParsedEmail {
  body?: string;
  attachments: ParsedAttachment[];
}

/** The files to store with a received email, in the shape sent emails keep theirs. */
function storedAttachments(attachments: ParsedAttachment[]): MimeAttachment[] {
  return attachments.flatMap(({filename, contentType, contentId, content}) =>
    content
      ? [
          {
            filename,
            contentType,
            content: content.toString('base64'),
            ...(contentId ? {contentId, disposition: 'inline' as const} : {disposition: 'attachment' as const}),
          },
        ]
      : [],
  );
}

/** The files as the event lists them. Each address is the file's place among the stored ones. */
function listAttachments(emailId: string, attachments: ParsedAttachment[]): ReceivedAttachment[] {
  let index = 0;

  return attachments.map(({filename, contentType, contentId, size, content}) => ({
    filename,
    contentType,
    size,
    contentId,
    url: content ? `${API_URI}/emails/${emailId}/attachments/${index++}` : null,
  }));
}

/** Text from an email header, without the control characters Postgres and HTTP headers refuse. */
function headerText(value: string | undefined, fallback: string): string {
  // Matching control characters is the point of this pattern.
  // eslint-disable-next-line no-control-regex
  return value?.replace(/[\x00-\x1F\x7F]/g, '').trim().slice(0, 255) || fallback;
}

/** The S3 object holding a received email, when the receipt rule delivers to S3. */
function storedMail(inbound: SesInbound): StoredMail | undefined {
  const action = inbound.receipt?.action;

  return action?.type === 'S3' && action.bucketName && action.objectKey
    ? {bucketName: action.bucketName, objectKey: action.objectKey}
    : undefined;
}

/**
 * The id of the row a received email gets in a project, the same every time (a version 8 UUID), so
 * a retry finds what an earlier attempt already recorded.
 */
function inboundEmailId(sesMessageId: string, projectId: string, recipient: string): string {
  const hex = createHash('sha256').update(`${sesMessageId}:${projectId}:${recipient}`).digest('hex');

  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

type EmailWithContext = Email & {contact: Contact; project: Project};

/** The SES webhook's work: outbound email events and inbound (received) mail. */
export class SesEventService {
  /**
   * Apply one outbound event (delivery, open, click, bounce, complaint) to its email.
   * @returns 'unknown' when no email row matches and the event could not be charged to a project
   */
  public static async applyEvent(event: SesEvent): Promise<'applied' | 'unknown' | 'missing-id'> {
    const messageId = sesString(event.mail?.messageId);

    if (!messageId) {
      signale.warn('[WEBHOOK] No messageId found in SNS notification');
      return 'missing-id';
    }

    const outcome = classify(event);

    const email = await prisma.email.findUnique({where: {messageId}, include: {contact: true, project: true}});

    if (!email) {
      if (await this.chargeOrphan(event, outcome, messageId)) {
        return 'applied';
      }

      // Error level: an event that matches no email row is silently lost, and SES gives up after
      // its retries. A run of these means the send path is not stamping `messageId`.
      signale.error(`[WEBHOOK] ${String(event.eventType)} event dropped — no email found for messageId: ${messageId}`);
      return 'unknown';
    }

    await this.applyToEmail(email, event, outcome, messageId);
    return 'applied';
  }

  private static async applyToEmail(
    email: EmailWithContext,
    event: SesEvent,
    outcome: SesOutcome,
    messageId: string,
  ): Promise<void> {
    // Mail addressed to the SES mailbox simulator is a rehearsal of bounce handling, not a
    // reputation event: it never leaves AWS, and AWS keeps it out of its own rates. It is
    // processed like any other below, but raises no operator alert and runs no enforcement, so a
    // sender testing their integration cannot warn or disable their own project.
    const isSimulated = email.simulated;
    const who = `${email.contact.email} from ${email.project.name}`;

    // SNS is at-least-once, so the same bounce or complaint arrives again hours or days later.
    // `email` is the row as it stood before this event; everything that is not idempotent -- the
    // first-seen timestamps, the operator alert and the enforcement that can disable a project --
    // is gated on these.
    const alreadyBounced = !!email.bouncedAt;
    const alreadyComplained = !!email.complainedAt;

    const now = new Date();
    const base: EmailEventBase = {
      subject: email.subject,
      from: email.from,
      fromName: email.fromName,
      messageId: email.messageId,
      emailId: email.id,
      templateId: email.templateId,
      campaignId: email.campaignId,
      sourceType: email.sourceType,
    };

    let update: Prisma.EmailUpdateInput = {};
    let eventName: string;
    let eventData: Record<string, unknown>;
    let suppress = false;
    let alert: (() => Promise<void>) | null = null;

    switch (outcome.kind) {
      case 'accountSuppression': {
        // The row keeps its status and gets no bouncedAt/complainedAt (the rates count those),
        // with no alert and no enforcement. The contact is still unsubscribed, since SES will drop
        // every later message to the address too; the event explains in the activity feed why
        // the email never arrived.
        signale.info(`[WEBHOOK] ${outcome.event} for ${who} is an SES account suppression (not counted)`);
        await ContactService.suppress(email.contactId);
        const data =
          outcome.event === 'Bounce'
            ? {
                ...base,
                bounceType: sesString(event.bounce?.bounceType),
                bounceSubType: outcome.subType,
                suppressedByProvider: true,
              }
            : {...base, complaintSubType: outcome.subType, suppressedByProvider: true};
        // Acknowledged like every follow-up: a retry would record the event and start its workflows again
        try {
          await EventService.trackEvent(
            email.projectId,
            outcome.event === 'Bounce' ? EMAIL_EVENTS.bounce : EMAIL_EVENTS.complaint,
            email.contactId,
            email.id,
            data,
          );
        } catch (error) {
          signale.error(`[WEBHOOK] ${outcome.event} for ${who} recorded, but a follow-up failed:`, error);
        }
        return;
      }

      case 'delivery':
        signale.success(`[WEBHOOK] Delivery confirmed for ${who}`);
        update = {status: EmailStatus.DELIVERED, deliveredAt: now};
        eventName = EMAIL_EVENTS.delivery;
        eventData = {...base, deliveredAt: now.toISOString()};
        break;

      case 'open':
        // Counting an automatic fetch as an open would stamp openedAt, move segments and resume
        // workflows waiting for a real one, so nothing is written for it
        if (outcome.automatic) {
          signale.info(`[WEBHOOK] Automatic open ignored for ${who}`);
          return;
        }
        signale.success(
          `[WEBHOOK] Open received for ${who} (isBotEvent: ${typeof event.open?.isBotEvent === 'string' ? event.open.isBotEvent : 'none'})`,
        );
        update = {status: EmailStatus.OPENED, opens: (email.opens || 0) + 1, ...(!email.openedAt && {openedAt: now})};
        eventName = EMAIL_EVENTS.open;
        eventData = {
          ...base,
          openedAt: email.openedAt?.toISOString() || now.toISOString(),
          opens: (email.opens || 0) + 1,
          isFirstOpen: !email.openedAt,
        };
        break;

      case 'click':
        signale.success(`[WEBHOOK] Click received for ${who}`);
        update = {
          status: EmailStatus.CLICKED,
          clicks: (email.clicks || 0) + 1,
          ...(!email.clickedAt && {clickedAt: now}),
        };
        eventName = EMAIL_EVENTS.click;
        eventData = {
          ...base,
          link: outcome.link,
          clickedAt: email.clickedAt?.toISOString() || now.toISOString(),
          clicks: (email.clicks || 0) + 1,
          isFirstClick: !email.clickedAt,
        };
        break;

      case 'bounce':
        eventName = EMAIL_EVENTS.bounce;
        if (outcome.permanence === 'transient') {
          // Soft bounce: the row and the contact are left alone, the event is tracked for visibility
          signale.info(`[WEBHOOK] Transient bounce received for ${who} (not counted toward bounce rate)`);
          eventData = {...base, bounceType: outcome.bounceType, ...outcome.details, transientBounce: true};
          break;
        }
        signale.warn(
          outcome.permanence === 'permanent'
            ? `[WEBHOOK] Permanent bounce received for ${who}`
            : `[WEBHOOK] Unknown bounce type (${String(outcome.bounceType)}) received for ${who} - treating as permanent`,
        );
        // The first bounce is the one that happened; a redelivery must not move the timestamp
        update = {status: EmailStatus.BOUNCED, bouncedAt: email.bouncedAt ?? now};
        suppress = true;
        eventData = {
          ...base,
          bounceType: outcome.bounceType,
          ...outcome.details,
          bouncedAt: (email.bouncedAt ?? now).toISOString(),
        };
        if (!isSimulated && !alreadyBounced) {
          alert = () =>
            NtfyService.notifyEmailBounce(
              email.project.name,
              email.projectId,
              email.contact.email,
              sesString(outcome.bounceType) ?? undefined,
            );
        }
        break;

      case 'complaint':
        signale.warn(`[WEBHOOK] Complaint received for ${who}`);
        update = {status: EmailStatus.COMPLAINED, complainedAt: email.complainedAt ?? now};
        suppress = true;
        eventName = EMAIL_EVENTS.complaint;
        // How the mailbox provider classified the report, and the client it came from: nothing
        // else stores the SES notification, and these tell a spam-button report apart from a
        // provider-generated one when a sender disputes it.
        eventData = {
          ...base,
          complainedAt: (email.complainedAt ?? now).toISOString(),
          complaintFeedbackType: sesString(event.complaint?.complaintFeedbackType),
          complaintSubType: sesString(event.complaint?.complaintSubType),
          userAgent: sesString(event.complaint?.userAgent),
          feedbackId: sesString(event.complaint?.feedbackId),
          arrivalDate: sesString(event.complaint?.arrivalDate),
        };
        if (!isSimulated && !alreadyComplained) {
          alert = () => NtfyService.notifyEmailComplaint(email.project.name, email.projectId, email.contact.email);
        }
        break;

      default:
        signale.warn(`[WEBHOOK] Unknown event type: ${String(event.eventType)}`);
        return;
    }

    if (suppress) {
      await ContactService.suppress(email.contactId);
    }

    // `status` is dropped when it would walk backwards over a later outcome (see nextStatus)
    await prisma.email.update({
      where: {id: email.id},
      data: {...update, status: nextStatus(email.status, update.status as EmailStatus | undefined)},
    });

    // Everything up to here is safe to repeat, so a failure above is answered with a 5xx and SNS
    // delivers the event again. What follows is not (opens and clicks are counted, events recorded
    // and workflows started), so a failure below is logged and the event acknowledged instead.
    try {
      // The campaign counters are recounted by the stats sweep rather than incremented here: this
      // runs once per recipient per event, and a write per event would serialize on one row.
      if (email.campaignId) {
        await CampaignService.markStatsDirty(email.campaignId);
      }

      // After the state is written, so a redelivery after a failure further down cannot alert twice
      if (alert) {
        await alert();
      }

      await EventService.trackEvent(email.projectId, eventName, email.contactId, email.id, eventData);

      // Enforce only on a suppression the project has not been charged for yet. A redelivered
      // notification leaves every rate where it was (they count bouncedAt/complainedAt rows), and
      // re-running enforcement on one could re-disable a project an operator re-enabled.
      const metric = reputationMetric(outcome);
      const isNewSuppression =
        (metric === 'bounce' && !alreadyBounced) || (metric === 'complaint' && !alreadyComplained);
      if (metric && isNewSuppression && !isSimulated) {
        // Also counted outside the row, so the rate survives the row being deleted later
        await SecurityService.recordSuppression(email.projectId, metric, messageId);
        await SecurityService.checkAndEnforceSecurityLimits(email.projectId, metric);
      }
    } catch (error) {
      signale.error(
        `[WEBHOOK] ${String(event.eventType)} for email ${email.id} recorded, but a follow-up failed:`,
        error,
      );
    }

    signale.success(`[WEBHOOK] Processed ${String(event.eventType)} event for email ${email.id}`);
  }

  /**
   * Charge a bounce or complaint to its project when the email row is already gone.
   *
   * Deleting contacts or resetting a project cascades their emails, and bounces and complaints
   * arrive minutes later; they must still count against the sender's record. The project comes
   * from the message tag the send path sets. With no row, a mailbox simulator send is recognised
   * by its destination instead of the row's `simulated` flag.
   *
   * @returns whether the message carried a project tag, i.e. was one of our metered sends
   */
  private static async chargeOrphan(event: SesEvent, outcome: SesOutcome, messageId: string): Promise<boolean> {
    const tags = event.mail?.tags as Record<string, unknown> | undefined;
    const tagValues = tags?.[SES_PROJECT_TAG];
    const projectId = Array.isArray(tagValues) ? sesString(tagValues[0]) : null;

    if (!projectId) {
      return false;
    }

    const destinations = Array.isArray(event.mail?.destination) ? event.mail.destination : [];
    const simulated = destinations.some(d => typeof d === 'string' && isMailboxSimulatorAddress(d));
    const metric = reputationMetric(outcome);

    if (metric && !simulated && (await SecurityService.recordSuppression(projectId, metric, messageId))) {
      signale.warn(`[WEBHOOK] ${metric} for deleted email ${messageId} charged to project ${projectId}`);
      await SecurityService.checkAndEnforceSecurityLimits(projectId, metric);
    }

    return true;
  }

  /**
   * Record an email received through SES receiving, for every project that verified the
   * recipient's domain: a contact for the sender, a RECEIVED email row, usage, and the
   * `email.received` event that workflows can start from.
   *
   * Safe to repeat for the same email: what an earlier attempt recorded is left as it is. Throws
   * when the content cannot be fetched, so the caller can try again.
   */
  public static async receive(inbound: SesInbound): Promise<void> {
    const recipients = (inbound.receipt?.recipients ?? []).filter((r): r is string => typeof r === 'string');
    const senderEmail = inbound.mail?.source;

    if (recipients.length === 0) {
      signale.warn('[WEBHOOK] No recipients found in inbound email');
      return;
    }

    // Every project records the sender as a contact; without a sender there is nobody to record
    if (!senderEmail) {
      signale.warn('[WEBHOOK] Inbound email without a sender, skipped');
      return;
    }

    // Parsed once: the content is the same for every recipient and project
    const stored = storedMail(inbound);
    const {body: htmlBody, attachments} = await this.readContent(inbound, stored);
    const sesMessageId = inbound.mail?.messageId;
    const subject = inbound.mail?.commonHeaders?.subject;

    for (const recipientEmail of recipients) {
      const rawDomain = recipientEmail.split('@')[1];

      if (!rawDomain) {
        signale.warn('[WEBHOOK] Invalid recipient email format:', recipientEmail);
        continue;
      }

      // A domain can be verified in several projects; each of them gets the email
      const domainRecords = await prisma.domain.findMany({
        where: {domain: normalizeDomain(rawDomain), verified: true},
        include: {project: true},
      });

      if (domainRecords.length === 0) {
        signale.info(`[WEBHOOK] No verified domain found for: ${rawDomain}`);
        continue;
      }

      for (const {project} of domainRecords) {
        const id = sesMessageId ? inboundEmailId(sesMessageId, project.id, recipientEmail) : undefined;
        const recorded = id
          ? await prisma.email.findUnique({
              where: {id},
              select: {id: true, contactId: true, events: {where: {name: EMAIL_EVENTS.received}, take: 1}},
            })
          : null;

        if (recorded?.events.length) {
          continue;
        }

        const inboundEmail =
          recorded ?? (await this.recordInbound(project, inbound, {
            id,
            senderEmail,
            recipientEmail,
            htmlBody,
            attachments,
          }));

        if (!inboundEmail) {
          continue;
        }

        await EventService.trackEvent(project.id, EMAIL_EVENTS.received, inboundEmail.contactId, inboundEmail.id, {
          emailId: inboundEmail.id,
          messageId: inbound.mail?.messageId,
          from: senderEmail,
          fromHeader: inbound.mail?.commonHeaders?.from?.[0] || senderEmail,
          to: recipientEmail,
          subject,
          timestamp: inbound.mail?.timestamp,
          recipients: inbound.receipt?.recipients,
          hasContent: !!stored || !!inbound.content,
          body: htmlBody,
          attachments: listAttachments(inboundEmail.id, attachments),
          spamVerdict: inbound.receipt?.spamVerdict?.status,
          virusVerdict: inbound.receipt?.virusVerdict?.status,
          spfVerdict: inbound.receipt?.spfVerdict?.status,
          dkimVerdict: inbound.receipt?.dkimVerdict?.status,
          dmarcVerdict: inbound.receipt?.dmarcVerdict?.status,
          processingTimeMillis: inbound.receipt?.processingTimeMillis,
        });

        signale.success(
          `[WEBHOOK] Created email.received event for ${senderEmail} → ${recipientEmail} (project: ${project.name})`,
        );
      }
    }

    if (stored) {
      await InboundMailStore.remove(stored);
    }
  }

  /** The sender's contact, the email row and its usage. Null when the project is over its limit. */
  private static async recordInbound(
    project: Project,
    inbound: SesInbound,
    email: {
      id?: string;
      senderEmail: string;
      recipientEmail: string;
      htmlBody?: string;
      attachments: ParsedAttachment[];
    },
  ): Promise<Email | null> {
    const limitCheck = await BillingLimitService.checkLimit(project.id, EmailSourceType.INBOUND);

    if (!limitCheck.allowed) {
      signale.warn(`[WEBHOOK] Inbound email blocked for project ${project.name}: ${limitCheck.message}`);
      return null;
    }

    const files = storedAttachments(email.attachments);

    // Subscribed by default: the sender wrote to this project first
    const contact = await ContactService.upsert(project.id, email.senderEmail, undefined, true);

    const inboundEmail = await prisma.email.create({
      data: {
        id: email.id,
        projectId: project.id,
        contactId: contact.id,
        subject: inbound.mail?.commonHeaders?.subject || '(No subject)',
        body: email.htmlBody || '',
        attachments: files.length > 0 ? toPrismaJson(files) : undefined,
        from: email.recipientEmail,
        sourceType: EmailSourceType.INBOUND,
        status: EmailStatus.RECEIVED,
        deliveredAt: new Date(inbound.mail?.timestamp || new Date()),
      },
    });

    // Two with attachments, as for sent email. Files that were not stored are not charged for.
    const units = emailUnits(files);
    await BillingLimitService.incrementUsage(project.id, EmailSourceType.INBOUND, units);
    await MeterService.recordDelivered({
      projectId: project.id,
      customer: project.customer,
      sourceType: EmailSourceType.INBOUND,
      units,
      idempotencyKey: `email_${inboundEmail.id}`,
      countsForReputation: false,
    });

    return inboundEmail;
  }

  /** The message's sanitized HTML body and its files, from S3 or from the notification itself. */
  private static async readContent(inbound: SesInbound, stored?: StoredMail): Promise<ParsedEmail> {
    let source: Readable;

    if (stored) {
      source = await InboundMailStore.open(stored);
    } else if (inbound.content && typeof inbound.content === 'string') {
      const isBase64 = inbound.receipt?.action?.encoding === 'BASE64';
      source = Readable.from([Buffer.from(inbound.content, isBase64 ? 'base64' : 'utf8')]);
    } else {
      return {attachments: []};
    }

    // Files SES found a virus in are listed, never stored
    const infected = inbound.receipt?.virusVerdict?.status === 'FAIL';
    const {body: raw, attachments} = await this.parse(source, infected ? 0 : maxAttachmentSizeMb() * 1024 * 1024);

    if (!raw) {
      return {attachments};
    }

    if (raw.length > MAX_BODY_LENGTH) {
      signale.warn(`[WEBHOOK] Body of inbound email ${inbound.mail?.messageId} cut to ${MAX_BODY_LENGTH} characters`);
    }

    // Postgres cannot store NUL in text
    const body = sanitizeHtml(raw.slice(0, MAX_BODY_LENGTH).replaceAll('\0', ''), {
      allowedTags: sanitizeHtml.defaults.allowedTags.concat(['img']),
      allowedAttributes: {
        ...sanitizeHtml.defaults.allowedAttributes,
        'img': ['src', 'alt', 'width', 'height'],
        '*': ['style'],
      },
      allowedSchemes: ['http', 'https', 'mailto'],
    });

    return {body, attachments};
  }

  /**
   * The body of a raw message, as HTML, and its files. Files are kept while they fit in `maxBytes`
   * together; one that does not is counted as it streams past, never held in memory. Rejects when
   * the source fails; a message that cannot be parsed has what was read so far, however often it is
   * tried.
   */
  private static parse(source: Readable, maxBytes: number): Promise<ParsedEmail> {
    return new Promise((resolve, reject) => {
      const parser = new MailParser();
      const email: ParsedEmail = {attachments: []};
      let room = maxBytes;

      parser.on('data', part => {
        if (part.type !== 'attachment') {
          email.body = (part.html || undefined) ?? part.textAsHtml ?? part.text;
          return;
        }

        let chunks: Buffer[] | null = [];
        let size = 0;

        part.content.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > room) {
            chunks = null;
          }
          chunks?.push(chunk);
        });
        part.content.on('end', () => {
          if (email.attachments.length < MAX_ATTACHMENTS) {
            if (chunks) {
              room -= size;
            }
            email.attachments.push({
              filename: headerText(part.filename || undefined, 'attachment'),
              contentType: headerText(part.contentType, 'application/octet-stream'),
              contentId: part.related && part.cid ? headerText(part.cid, '') || null : null,
              size,
              content: chunks ? Buffer.concat(chunks) : undefined,
            });
          }
          part.release?.();
        });
      });
      parser.on('end', () => resolve(email));
      parser.on('error', error => {
        signale.error('[WEBHOOK] Failed to parse email content:', error);
        source.destroy();
        resolve(email);
      });

      source.on('error', reject);
      source.pipe(parser);
    });
  }
}
