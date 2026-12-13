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
