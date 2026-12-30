import type {Contact, Email, Project} from '@plunk/db';
import {EmailSourceType, EmailStatus, TemplateType, TrackingMode} from '@plunk/db';
import signale from 'signale';

import {toPrismaJson} from '../database/json.js';
import {DASHBOARD_URI, LANDING_URI, STRIPE_ENABLED} from '../app/constants.js';
import {prisma} from '../database/prisma.js';
import {redis} from '../database/redis.js';
import {ConflictError, ErrorCode, HttpException, NotFound} from '../exceptions/index.js';
import {contactLocale, createTranslatorSync, firstEmail, renderTemplate, wrapEmailWithStyles} from '@plunk/shared';

import type {MimeAttachment} from '../utils/mime.js';

import {BillingLimitService, emailUnits} from './BillingLimitService.js';
import {ContactService} from './ContactService.js';
import {DomainService} from './DomainService.js';
import {withSourceEmail} from './EmailHeaderService.js';
import {Keys} from './keys.js';
import {QueueService} from './QueueService.js';
import {ThrottleService} from './ThrottleService.js';

interface EmailContent {
  projectId: string;
  contactId: string;
  subject: string;
  body: string;
  from: string;
  fromName?: string;
  replyTo?: string;
  templateId?: string;
}

/** One email to queue, by where it comes from */
export type OutboundEmail = EmailContent &
  (
    | {
        kind: 'transactional';
        toName?: string;
        headers?: Record<string, string>;
        attachments?: MimeAttachment[];
        /** Track opens and clicks, whatever the template and the project say */
        tracking?: boolean;
        /** Hold the email until then (`delivery.at`) */
        scheduledFor?: Date;
        /** The secret key that sent it (/v1/send, SMTP) */
        apiKeyId?: string;
      }
    | {
        kind: 'campaign';
        campaignId: string;
        /** A transactional campaign: no unsubscribe footer, sent to unsubscribed contacts too */
        transactional: boolean;
      }
    | {
        kind: 'workflow';
        workflowExecutionId: string;
        workflowStepExecutionId: string;
        /** A custom recipient instead of the contact's address; tracking stays with the contact */
        recipientEmail?: string;
      }
  );

/**
 * Where a workflow's custom recipient is kept on the email row until the send: a header,
 * removed before the message is built. Never taken from a caller's own headers.
 */
const RECIPIENT_OVERRIDE_HEADER = 'X-Plunk-Recipient-Override';

const OUTBOUND_SOURCE_TYPES = [EmailSourceType.TRANSACTIONAL, EmailSourceType.CAMPAIGN, EmailSourceType.WORKFLOW];

/** The address to send to, and the headers to send, for a stored email */
export function resolveRecipient(
  contactEmail: string,
  headers: unknown,
): {recipient: string; headers: Record<string, string> | undefined} {
  if (!headers || typeof headers !== 'object' || Array.isArray(headers)) {
    return {recipient: contactEmail, headers: undefined};
  }

  const {[RECIPIENT_OVERRIDE_HEADER]: override, ...rest} = headers as Record<string, string>;
  return {recipient: override || contactEmail, headers: Object.keys(rest).length > 0 ? rest : undefined};
}

/**
 * Email Service
 * Builds and queues outbound email. The send itself is jobs/email-processor.ts, and the SES
 * events that follow it are handled by controllers/Webhooks.ts.
 */
export class EmailService {
  /**
   * Store an email and queue it for the send worker. Refuses (429) when the project's billing
   * limit for its kind of email is reached; a campaign batch checks that itself, once.
   *
   * The source type decides the footer, tracking and which limit applies: a transactional
   * template or campaign sends as TRANSACTIONAL whatever started it. A marketing email to an
   * unsubscribed contact is refused for /v1/send (400) and recorded as FAILED for a workflow;
   * a campaign's audience is already filtered.
   */
  public static async enqueue(email: OutboundEmail): Promise<Email> {
    const templateType = email.templateId
      ? (await prisma.template.findUnique({where: {id: email.templateId}, select: {type: true}}))?.type
      : undefined;

    let sourceType: EmailSourceType;
    switch (email.kind) {
      case 'transactional':
        sourceType = EmailSourceType.TRANSACTIONAL;
        break;
      case 'campaign':
        sourceType = email.transactional ? EmailSourceType.TRANSACTIONAL : EmailSourceType.CAMPAIGN;
        break;
      case 'workflow':
        sourceType =
          templateType === TemplateType.TRANSACTIONAL ? EmailSourceType.TRANSACTIONAL : EmailSourceType.WORKFLOW;
        break;
    }

    let headers = email.kind === 'transactional' ? withoutHeader(email.headers, RECIPIENT_OVERRIDE_HEADER) : undefined;
    const attachments = email.kind === 'transactional' && email.attachments?.length ? email.attachments : undefined;

    const row = {
      projectId: email.projectId,
      contactId: email.contactId,
      subject: email.subject,
      body: email.body,
      from: email.from,
      fromName: email.fromName,
      replyTo: email.replyTo,
      templateId: email.templateId,
      sourceType,
      ...(email.kind === 'transactional' && {
        toName: email.toName,
        apiKeyId: email.apiKeyId,
        trackingOverride: email.tracking,
      }),
      ...(email.kind === 'campaign' && {campaignId: email.campaignId}),
      ...(email.kind === 'workflow' && {
        workflowExecutionId: email.workflowExecutionId,
        workflowStepExecutionId: email.workflowStepExecutionId,
      }),
    };

    const marketingTemplateToCheck = email.kind === 'transactional' && templateType === TemplateType.MARKETING;
    // A custom workflow recipient is not on the contact list, so the contact's choice does not apply
    const workflowToCheck =
      email.kind === 'workflow' && sourceType !== EmailSourceType.TRANSACTIONAL && !email.recipientEmail;

    if (marketingTemplateToCheck || workflowToCheck) {
      const contact = await prisma.contact.findUnique({
        where: {id: email.contactId},
        select: {subscribed: true, email: true},
      });

      if (!contact?.subscribed) {
        if (email.kind === 'transactional') {
          throw new HttpException(
            400,
            `Cannot send marketing template to unsubscribed contact ${contact?.email || email.contactId}. Use a transactional template or send without a template.`,
          );
        }

        signale.info(`[EMAIL] Skipping marketing email to unsubscribed contact ${email.contactId}`);
        return prisma.email.create({
          data: {...row, status: EmailStatus.FAILED, error: 'Contact is unsubscribed from marketing emails'},
        });
      }
    }

    // A campaign checks the limit once per batch and sends only what fits (processBatch)
    const limitCheck =
      email.kind === 'campaign'
        ? {allowed: true, warning: false, message: undefined}
        : await BillingLimitService.checkLimit(email.projectId, sourceType);

    if (!limitCheck.allowed) {
      throw new HttpException(
        429,
        limitCheck.message || `Billing limit exceeded for ${sourceType.toLowerCase()} emails`,
        ErrorCode.BILLING_LIMIT_EXCEEDED,
      );
    }

    if (limitCheck.warning) {
      signale.warn(`[BILLING_LIMIT] ${limitCheck.message}`);
    }

    if (email.kind === 'workflow' && email.recipientEmail) {
      headers = {[RECIPIENT_OVERRIDE_HEADER]: email.recipientEmail};
    }

    const scheduledFor = email.kind === 'transactional' ? email.scheduledFor : undefined;

    const created = await prisma.email.create({
      data: {
        ...row,
        headers: headers ? toPrismaJson(headers) : undefined,
        attachments: attachments ? toPrismaJson(attachments) : undefined,
        status: scheduledFor ? EmailStatus.SCHEDULED : EmailStatus.PENDING,
        scheduledFor,
      },
    });

    // A scheduled email counts in the month it was accepted, the same month the limit was
    // checked against
    await BillingLimitService.incrementUsage(email.projectId, sourceType, emailUnits(attachments));

    // A scheduled one waits in the queue until its time
    const delay = scheduledFor ? Math.max(0, scheduledFor.getTime() - Date.now()) : undefined;
    await QueueService.queueEmail(created.id, sourceType, delay);

    return created;
  }

  /** Send a user the first email from a verified domain of the project, to their own address. */
  public static async sendFirst(projectId: string, userId: string, domain: string): Promise<Email> {
    const {from, subject, body} = firstEmail(domain);
    await DomainService.verifyEmailDomain(from, projectId);

    const user = await prisma.user.findUniqueOrThrow({where: {id: userId}, select: {email: true}});
    const contact = await ContactService.upsert(projectId, user.email, undefined, undefined, false);

    const email = await this.enqueue({kind: 'transactional', projectId, contactId: contact.id, from, subject, body});

    // The dashboard would say for minutes longer, from the cache, that nothing was sent yet
    await redis.del(Keys.Activity.stats(projectId, 'all', 'now'));

    return email;
  }

  /** Whether an email of the project ever left for its recipient. One that failed or bounced doesn't count. */
  public static async hasSent(projectId: string): Promise<boolean> {
    const sent = await prisma.email.findFirst({
      where: {
        projectId,
        sourceType: {in: OUTBOUND_SOURCE_TYPES},
        status: {
          in: [
            EmailStatus.SENT,
            EmailStatus.DELIVERED,
            EmailStatus.OPENED,
            EmailStatus.CLICKED,
            EmailStatus.COMPLAINED,
          ],
        },
      },
      select: {id: true},
    });

    return sent !== null;
  }

  /** The status of the last email the project sent, or null when it never sent one. */
  public static async latestStatus(projectId: string): Promise<EmailStatus | null> {
    // One lookup per type, because the index on a project's emails has the type before the date
    const latest = await Promise.all(
      OUTBOUND_SOURCE_TYPES.map(sourceType =>
        prisma.email.findFirst({
          where: {projectId, sourceType},
          orderBy: {createdAt: 'desc'},
          select: {status: true, createdAt: true},
        }),
      ),
    );

    return (
      latest.filter(email => email !== null).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0]?.status ??
      null
    );
  }

  /**
   * One email of the project, as the email resource endpoints return it
   */
  public static async getEmail(projectId: string, emailId: string) {
    const email = await prisma.email.findFirst({
      where: {id: emailId, projectId},
      select: {
        id: true,
        status: true,
        sourceType: true,
        subject: true,
        scheduledFor: true,
        sentAt: true,
        createdAt: true,
        contact: {select: {id: true, email: true}},
      },
    });

    if (!email) {
      throw new NotFound('Email', emailId);
    }

    return email;
  }

  /**
   * One attachment of an email, by its place in the list. Read out of the JSON in the database, so
   * the other files are not loaded along with it.
   */
  public static async getAttachment(projectId: string, emailId: string, index: number): Promise<MimeAttachment> {
    const [row] = await prisma.$queryRaw<{attachment: MimeAttachment | null}[]>`
      SELECT attachments -> ${index}::int AS attachment
      FROM emails
      WHERE id = ${emailId} AND "projectId" = ${projectId}`;

    if (!row?.attachment) {
      throw new NotFound('Attachment');
    }

    return row.attachment;
  }

  /**
   * Move a scheduled transactional email to a new time. Only an email still SCHEDULED can
   * move; the update decides, so it cannot race the email being sent.
   */
  public static async reschedule(projectId: string, emailId: string, scheduledFor: Date) {
    const moved = await prisma.email.updateMany({
      where: {id: emailId, projectId, status: EmailStatus.SCHEDULED, sourceType: EmailSourceType.TRANSACTIONAL},
      data: {scheduledFor},
    });

    if (moved.count === 0) {
      await this.assertScheduled(projectId, emailId);
    }

    await QueueService.rescheduleEmail(emailId, Math.max(0, scheduledFor.getTime() - Date.now()));
    await ThrottleService.shift(emailId, scheduledFor);

    return this.getEmail(projectId, emailId);
  }

  /**
   * Cancel a scheduled transactional email. It is kept as CANCELLED, not billed, and the
   * notification it held under `delivery.throttle` may be sent again straight away.
   */
  public static async cancelScheduled(projectId: string, emailId: string) {
    const cancelled = await prisma.email.updateMany({
      where: {id: emailId, projectId, status: EmailStatus.SCHEDULED, sourceType: EmailSourceType.TRANSACTIONAL},
      data: {status: EmailStatus.CANCELLED},
    });

    if (cancelled.count === 0) {
      await this.assertScheduled(projectId, emailId);
    }

    await QueueService.removeEmailJob(emailId);
    await ThrottleService.releaseForEmail(emailId);

    return this.getEmail(projectId, emailId);
  }

  /** Explain why an email could not be rescheduled or cancelled: missing, or no longer scheduled */
  private static async assertScheduled(projectId: string, emailId: string): Promise<never> {
    const email = await this.getEmail(projectId, emailId);

    throw new ConflictError(
      `Only scheduled transactional emails can be changed; this one is ${email.status.toLowerCase()}`,
      {status: email.status},
      ErrorCode.EMAIL_NOT_SCHEDULED,
    );
  }

  /**
   * Render a single email's subject and body.
   *
   * Uses the shared Liquid renderer from @plunk/shared, which caches parsed templates,
   * so the per-email call sites here don't re-parse the same body for every recipient.
   * When rendering a known template for many contacts in one pass, prefer
   * `compileTemplate` to hoist the parse out of the loop entirely (see CampaignService).
   */
  public static format({subject, body, data}: {subject: string; body: string; data: Record<string, unknown>}): {
    subject: string;
    body: string;
  } {
    return {
      subject: renderTemplate(subject, data),
      body: renderTemplate(body, data),
    };
  }

  /**
   * Decide whether one email is tracked. The most specific setting wins: the `tracking`
   * field of the `POST /v1/send` call that created it, then its campaign's or template's
   * own setting, then the project's tracking mode. Null at any level means "no opinion", so
   * the decision falls through to the next.
   *
   * `source` is the campaign or template the email was written in, null for a send with
   * inline content.
   */
  public static resolveTracking(params: {
    trackingMode: TrackingMode;
    emailOverride?: boolean | null;
    source?: {type: TemplateType; tracking: boolean | null} | null;
  }): boolean {
    return (
      params.emailOverride ?? params.source?.tracking ?? this.shouldTrackEmail(params.trackingMode, params.source?.type)
    );
  }

  /** What the project's mode says for an email of this template or campaign type */
  private static shouldTrackEmail(trackingMode: TrackingMode, type?: TemplateType): boolean {
    switch (trackingMode) {
      case TrackingMode.ENABLED:
        return true;
      case TrackingMode.DISABLED:
        return false;
      case TrackingMode.MARKETING_ONLY:
        // The template's or campaign's own type, not how the email was triggered: a marketing
        // template counts through /v1/send too, and inline content is never marked as marketing
        return type === TemplateType.MARKETING;
      default:
        return true;
    }
  }

  /**
   * Add the unsubscribe footer and, when billing is enabled, the Plunk badge for free-tier projects
   */
  public static compile({
    content,
    contact,
    project,
    includeUnsubscribe = true,
    sourceEmailId,
  }: {
    content: string;
    contact: Contact;
    project: Project;
    includeUnsubscribe?: boolean;
    /**
     * Id of the email this footer is being rendered into, so an opt-out from the
     * footer link can be attributed to it. See {@link withSourceEmail}.
     */
    sourceEmailId?: string;
  }): string {
    let html = wrapEmailWithStyles(content);

    const unsubscribeHtml = includeUnsubscribe
      ? (() => {
          const translator = createTranslatorSync(contactLocale(contact.data, project.language));
          const unsubscribeText = translator.t('email.footer.unsubscribeText', {
            projectName: project.name,
          });
          const updatePreferencesText = translator.t('email.footer.updatePreferences');

          return `<table align="center" width="100%" style="max-width: 480px; width: 100%; margin-left: auto; margin-right: auto; font-family: Inter, ui-sans-serif, system-ui, sans-serif, 'Apple Color Emoji', 'Segoe UI Emoji', 'Segoe UI Symbol', 'Noto Color Emoji'; border: 0; cellpadding: 0; cellspacing: 0;" role="presentation">
          <tbody>
            <tr>
              <td>
                <hr style="border: none; border-top: 1px solid #eaeaea; width: 100%; margin-top: 12px; margin-bottom: 12px;">
                <p dir="${translator.dir}" style="font-size: 12px; line-height: 24px; margin: 16px 0; text-align: center; color: rgb(64, 64, 64);">
                  ${unsubscribeText}
                  <a href="${withSourceEmail(`${DASHBOARD_URI}/unsubscribe/${contact.id}`, sourceEmailId)}">${updatePreferencesText}</a>.
                </p>
              </td>
            </tr>
          </tbody>
        </table>`;
        })()
      : '';

    // No subscription means free tier, which carries the badge
    const badgeHtml =
      STRIPE_ENABLED && project.subscription === null
        ? `<table align="center" border="0" cellpadding="0" cellspacing="0" role="presentation" style="width:100%;">
          <tbody>
            <tr>
              <td style="direction:ltr;font-size:0px;padding:20px 0;text-align:center;">
                <div class="mj-column-per-100 mj-outlook-group-fix" style="font-size:0px;text-align:left;direction:ltr;display:inline-block;vertical-align:top;width:100%;">
                  <table border="0" cellpadding="0" cellspacing="0" role="presentation" style="vertical-align:top;" width="100%">
                    <tbody>
                      <tr>
                        <td align="center" style="font-size:0px;padding:10px 25px;word-break:break-word;">
                          <table border="0" cellpadding="0" cellspacing="0" role="presentation" style="border-collapse:collapse;border-spacing:0px;">
                            <tbody>
                              <tr>
                                <td style="width:180px;">
                                  <a href="${LANDING_URI}?ref=badge" target="_blank">
                                    <img alt="Powered by Plunk" height="auto" src="https://www.useplunk.com/assets/badge.png" style="border:0;display:block;outline:none;text-decoration:none;height:auto;width:100%;font-size:13px;" width="180" />
                                  </a>
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </td>
            </tr>
          </tbody>
        </table>`
        : '';

    const footerHtml = `${unsubscribeHtml}${badgeHtml}`;

    if (html.includes('</body>')) {
      html = html.replace('</body>', `${footerHtml}</body>`);
    } else {
      html = `${html}${footerHtml}`;
    }

    return html;
  }
}

function withoutHeader(headers: Record<string, string> | undefined, name: string): Record<string, string> | undefined {
  if (!headers) return undefined;
  const kept = Object.fromEntries(Object.entries(headers).filter(([key]) => key.toLowerCase() !== name.toLowerCase()));
  return Object.keys(kept).length > 0 ? kept : undefined;
}
