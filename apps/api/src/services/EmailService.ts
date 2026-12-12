import type {Contact, Email, Project} from '@plunk/db';
import {EmailSourceType, EmailStatus, TemplateType, TrackingMode} from '@plunk/db';
import {toPrismaJson} from '@plunk/types';
import signale from 'signale';

import {DASHBOARD_URI, LANDING_URI, STRIPE_ENABLED} from '../app/constants.js';
import {prisma} from '../database/prisma.js';
import {ConflictError, ErrorCode, HttpException, NotFound} from '../exceptions/index.js';
import {createTranslatorSync, detectCustomHtmlPatterns, renderTemplate} from '@plunk/shared';

import type {MimeAttachment} from '../utils/mime.js';

import {BillingLimitService, emailUnits} from './BillingLimitService.js';
import {withSourceEmail} from './EmailHeaderService.js';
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
      ...(email.kind === 'transactional' && {toName: email.toName, apiKeyId: email.apiKeyId}),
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

  public static shouldTrackEmail(trackingMode: TrackingMode, sourceType: EmailSourceType): boolean {
    switch (trackingMode) {
      case TrackingMode.ENABLED:
        return true;
      case TrackingMode.DISABLED:
        return false;
      case TrackingMode.MARKETING_ONLY:
        // Track only campaigns and workflows (marketing), not transactional emails
        return sourceType !== EmailSourceType.TRANSACTIONAL;
      default:
        return true;
    }
  }

  /**
   * Wraps visual editor content with a full HTML document and prose styles.
   * Mirrors wrapEmailWithStyles() in apps/web/src/lib/emailStyles.ts so sent emails
   * match the preview modal exactly.
   */
  private static wrapWithEmailStyles(htmlBody: string): string {
    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
    /* Base reset */
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 16px;
      font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      line-height: 1.5;
      color: #111827;
    }

    /* Tailwind Typography (prose) base styles */
    .prose {
      color: #374151;
      max-width: 600px;
    }
    .prose [class~="lead"] {
      color: #4b5563;
      font-size: 1.25em;
      line-height: 1.6;
      margin-top: 1.2em;
      margin-bottom: 1.2em;
    }
    .prose a {
      color: #3b82f6;
      text-decoration: underline;
      font-weight: 500;
    }
    .prose strong {
      color: #111827;
      font-weight: 600;
    }
    .prose ol, .prose ul {
      margin-top: 1.25em;
      margin-bottom: 1.25em;
      padding-left: 1.625em;
    }
    .prose li {
      margin-top: 0.5em;
      margin-bottom: 0.5em;
    }
    .prose ol > li {
      padding-left: 0.375em;
    }
    .prose ul > li {
      padding-left: 0.375em;
    }
    .prose > ul > li p {
      margin-top: 0.75em;
      margin-bottom: 0.75em;
    }
    .prose > ul > li > *:first-child {
      margin-top: 1.25em;
    }
    .prose > ul > li > *:last-child {
      margin-bottom: 1.25em;
    }
    .prose > ol > li > *:first-child {
      margin-top: 1.25em;
    }
    .prose > ol > li > *:last-child {
      margin-bottom: 1.25em;
    }
    .prose ul ul, .prose ul ol, .prose ol ul, .prose ol ol {
      margin-top: 0.75em;
      margin-bottom: 0.75em;
    }
    .prose hr {
      border: none;
      border-top: 1px solid #e5e7eb;
      margin-top: 3em;
      margin-bottom: 3em;
    }
    .prose blockquote {
      font-weight: 500;
      font-style: italic;
      color: #111827;
      border-left-width: 0.25rem;
      border-left-color: #e5e7eb;
      quotes: "\\201C""\\201D""\\2018""\\2019";
      margin-top: 1.6em;
      margin-bottom: 1.6em;
      padding-left: 1em;
    }
    .prose h1 {
      color: #111827;
      font-weight: 800;
      font-size: 2.25em;
      margin-top: 0;
      margin-bottom: 0.8888889em;
      line-height: 1.1111111;
    }
    .prose h2 {
      color: #111827;
      font-weight: 700;
      font-size: 1.5em;
      margin-top: 2em;
      margin-bottom: 1em;
      line-height: 1.3333333;
    }
    .prose h3 {
      color: #111827;
      font-weight: 600;
      font-size: 1.25em;
      margin-top: 1.6em;
      margin-bottom: 0.6em;
      line-height: 1.6;
    }
    .prose h4 {
      color: #111827;
      font-weight: 600;
      margin-top: 1.5em;
      margin-bottom: 0.5em;
      line-height: 1.5;
    }
    .prose img {
      margin-top: 2em;
      margin-bottom: 2em;
    }
    .prose figure {
      margin-top: 2em;
      margin-bottom: 2em;
    }
    .prose figure > * {
      margin-top: 0;
      margin-bottom: 0;
    }
    .prose code {
      color: #111827;
      font-weight: 600;
      font-size: 0.875em;
    }
    .prose code::before {
      content: "\`";
    }
    .prose code::after {
      content: "\`";
    }
    .prose pre {
      color: #e5e7eb;
      background-color: #1f2937;
      overflow-x: auto;
      font-size: 0.875em;
      line-height: 1.7142857;
      margin-top: 1.7142857em;
      margin-bottom: 1.7142857em;
      border-radius: 0.375rem;
      padding-top: 0.8571429em;
      padding-right: 1.1428571em;
      padding-bottom: 0.8571429em;
      padding-left: 1.1428571em;
    }
    .prose pre code {
      background-color: transparent;
      border-width: 0;
      border-radius: 0;
      padding: 0;
      font-weight: 400;
      color: inherit;
      font-size: inherit;
      font-family: inherit;
      line-height: inherit;
    }
    .prose pre code::before {
      content: none;
    }
    .prose pre code::after {
      content: none;
    }
    .prose table {
      width: 100%;
      table-layout: auto;
      text-align: left;
      margin-top: 2em;
      margin-bottom: 2em;
      font-size: 0.875em;
      line-height: 1.7142857;
      border-collapse: collapse;
    }
    .prose thead {
      border-bottom-width: 1px;
      border-bottom-color: #d1d5db;
    }
    .prose thead th {
      color: #111827;
      font-weight: 600;
      vertical-align: bottom;
      padding-right: 0.5714286em;
      padding-bottom: 0.5714286em;
      padding-left: 0.5714286em;
    }
    .prose tbody tr {
      border-bottom-width: 1px;
      border-bottom-color: #e5e7eb;
    }
    .prose tbody tr:last-child {
      border-bottom-width: 0;
    }
    .prose tbody td {
      vertical-align: top;
      padding-top: 0.5714286em;
      padding-right: 0.5714286em;
      padding-bottom: 0.5714286em;
      padding-left: 0.5714286em;
    }
    .prose p {
      margin-top: 1.25em;
      margin-bottom: 1.25em;
    }

    /* prose-sm modifier */
    .prose-sm {
      font-size: 0.875rem;
      line-height: 1.7142857;
    }
    .prose-sm p {
      margin-top: 1.1428571em;
      margin-bottom: 1.1428571em;
    }
    .prose-sm h1 {
      font-size: 2.1428571em;
      margin-top: 0;
      margin-bottom: 0.8em;
      line-height: 1.2;
    }
    .prose-sm h2 {
      font-size: 1.4285714em;
      margin-top: 1.6em;
      margin-bottom: 0.8em;
      line-height: 1.4;
    }
    .prose-sm h3 {
      font-size: 1.2857143em;
      margin-top: 1.5555556em;
      margin-bottom: 0.4444444em;
      line-height: 1.5555556;
    }
    .prose-sm h4 {
      margin-top: 1.4285714em;
      margin-bottom: 0.5714286em;
      line-height: 1.4285714;
    }
    .prose-sm img {
      margin-top: 1.7142857em;
      margin-bottom: 1.7142857em;
    }
    .prose-sm ol, .prose-sm ul {
      margin-top: 1.1428571em;
      margin-bottom: 1.1428571em;
      padding-left: 1.5714286em;
    }
    .prose-sm li {
      margin-top: 0.2857143em;
      margin-bottom: 0.2857143em;
    }

    /* max-w-none utility */
    .max-w-none {
      max-width: none;
    }

    /* Custom editor styles */
    .variable-highlight, .variable-placeholder, .variable-mention {
      background-color: #dbeafe;
      color: #1e40af;
      padding: 2px 6px;
      border-radius: 3px;
      font-family: 'Courier New', monospace;
      font-size: 14px;
      display: inline;
    }

    .prose table {
      border-collapse: collapse;
      width: 100%;
      margin: 16px 0;
    }

    .prose th, .prose td {
      border: 1px solid #e5e7eb;
      padding: 8px 12px;
      text-align: left;
      min-width: 100px;
    }

    .prose th {
      background-color: #f3f4f6;
      font-weight: 600;
    }

    .prose img {
      max-width: 100%;
      height: auto;
      display: block;
      margin: 16px 0;
    }

    .prose .resizable-image-wrapper {
      display: block;
      margin: 16px 0;
    }

    .prose .resizable-image-container {
      display: inline-block;
      position: relative;
      max-width: 100%;
    }

    .prose .resizable-image-container img {
      margin: 0;
    }
  </style>
</head>
<body>
  <div class="prose prose-sm max-w-none">
    ${htmlBody}
  </div>
</body>
</html>`;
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
    // Wrap visual editor content with prose styles so the sent email matches the preview modal.
    // Custom HTML (from the HTML editor) already carries its own styles and is used as-is.
    let html = detectCustomHtmlPatterns(content) ? content : this.wrapWithEmailStyles(content);

    const unsubscribeHtml = includeUnsubscribe
      ? (() => {
          // A contact's own locale overrides the project language
          const contactLocale =
            contact.data &&
            typeof contact.data === 'object' &&
            !Array.isArray(contact.data) &&
            'locale' in contact.data &&
            typeof contact.data.locale === 'string'
              ? contact.data.locale
              : null;

          const translator = createTranslatorSync(contactLocale || project.language || 'en');
          const unsubscribeText = translator.t('email.footer.unsubscribeText', {
            projectName: project.name,
          });
          const updatePreferencesText = translator.t('email.footer.updatePreferences');

          return `<table align="center" width="100%" style="max-width: 480px; width: 100%; margin-left: auto; margin-right: auto; font-family: Inter, ui-sans-serif, system-ui, sans-serif, 'Apple Color Emoji', 'Segoe UI Emoji', 'Segoe UI Symbol', 'Noto Color Emoji'; border: 0; cellpadding: 0; cellspacing: 0;" role="presentation">
          <tbody>
            <tr>
              <td>
                <hr style="border: none; border-top: 1px solid #eaeaea; width: 100%; margin-top: 12px; margin-bottom: 12px;">
                <p style="font-size: 12px; line-height: 24px; margin: 16px 0; text-align: center; color: rgb(64, 64, 64);">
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
                                    <img alt="Powered by Plunk" height="auto" src="https://cdn.useplunk.com/badge.png" style="border:0;display:block;outline:none;text-decoration:none;height:auto;width:100%;font-size:13px;" width="180" />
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
