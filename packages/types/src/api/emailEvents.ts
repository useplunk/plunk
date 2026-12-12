/**
 * The events Plunk records about an email's life, and what each carries in `data`. Written by the
 * send worker and the SES webhook; read by activity, analytics and deliverability (some of those
 * read them in SQL, so a renamed field must be renamed there too).
 */
export const EMAIL_EVENTS = {
  sent: 'email.sent',
  delivery: 'email.delivery',
  open: 'email.open',
  click: 'email.click',
  bounce: 'email.bounce',
  complaint: 'email.complaint',
  received: 'email.received',
} as const;

export type EmailEventName = (typeof EMAIL_EVENTS)[keyof typeof EMAIL_EVENTS];

/**
 * The SES bounce or complaint subtype for a message SES never sent because the address is on the
 * account-level suppression list: not something the recipient's mailbox did.
 */
export const SES_ACCOUNT_SUPPRESSION = 'OnAccountSuppressionList';

/** Fields every outbound email event carries, copied from the email row. */
export interface EmailEventBase {
  subject: string;
  from: string;
  fromName: string | null;
  messageId: string | null;
  emailId: string;
  templateId: string | null;
  campaignId: string | null;
  sourceType: string;
}

/** What the receiving server said about a bounce, kept for support. */
export interface BounceDetails {
  bounceSubType: string | null;
  diagnosticCode: string | null;
  feedbackId: string | null;
}

export interface EmailDeliveryEventData extends EmailEventBase {
  deliveredAt: string;
}

export interface EmailOpenEventData extends EmailEventBase {
  openedAt: string;
  opens: number;
  isFirstOpen: boolean;
}

export interface EmailClickEventData extends EmailEventBase {
  link: unknown;
  clickedAt: string;
  clicks: number;
  isFirstClick: boolean;
}

export type EmailBounceEventData = EmailEventBase &
  (
    | (BounceDetails & {bounceType: unknown; bouncedAt: string})
    | (BounceDetails & {bounceType: unknown; transientBounce: true})
    | {bounceType: string | null; bounceSubType: unknown; suppressedByProvider: true}
  );

export type EmailComplaintEventData = EmailEventBase &
  (
    | {
        complainedAt: string;
        complaintFeedbackType: string | null;
        complaintSubType: string | null;
        userAgent: string | null;
        feedbackId: string | null;
        arrivalDate: string | null;
      }
    | {complaintSubType: unknown; suppressedByProvider: true}
  );
