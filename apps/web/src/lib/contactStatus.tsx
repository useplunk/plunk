import type {Contact} from '@plunk/db';
import type {ContactSubscriptionStatus} from '@plunk/types';
import {Badge} from '@plunk/ui';
import {Clock, MailCheck, MailX} from 'lucide-react';

import {formatDate} from './format';

/**
 * How the dashboard reads a contact's subscription state.
 *
 * `snoozed` is derived rather than stored: a snooze is `subscribed = false` plus a date, which
 * is what lets every send path suppress a snoozed contact through the `subscribed` filter it
 * already has. The cost of that is exactly this -- the two "not subscribed" states look
 * identical until you check the date, so every surface that reports status has to go through
 * here rather than branching on the boolean.
 */
export function contactStatus(contact: Pick<Contact, 'subscribed' | 'snoozedUntil'>): ContactSubscriptionStatus {
  if (contact.subscribed) {
    return 'subscribed';
  }

  return contact.snoozedUntil ? 'snoozed' : 'unsubscribed';
}

const STATUS_LABEL: Record<ContactSubscriptionStatus, string> = {
  subscribed: 'Subscribed',
  snoozed: 'Snoozed',
  unsubscribed: 'Unsubscribed',
};

/**
 * The status badge, shared by the table and card views of the contacts list so the two cannot
 * disagree. Snoozed takes a neutral fill rather than a red one: the contact is coming back, and
 * colouring it like a loss would misreport the list's health.
 */
export function ContactStatusBadge({
  contact,
  showSnoozeEnd = false,
}: {
  contact: Pick<Contact, 'subscribed' | 'snoozedUntil'>;
  /** Puts the end of a snooze in the badge instead of its tooltip, where there is room for it. */
  showSnoozeEnd?: boolean;
}) {
  const status = contactStatus(contact);
  const snoozeEnd = contact.snoozedUntil && status === 'snoozed' ? formatDate(contact.snoozedUntil) : null;

  return (
    <Badge
      variant={status === 'subscribed' ? 'success' : status === 'snoozed' ? 'neutral' : 'destructive'}
      title={snoozeEnd ? `Resumes on ${snoozeEnd}` : undefined}
      className="shrink-0"
    >
      {snoozeEnd && showSnoozeEnd ? `Snoozed until ${snoozeEnd}` : STATUS_LABEL[status]}
    </Badge>
  );
}

/** The matching icon shown beside the email address. */
export function ContactStatusIcon({contact}: {contact: Pick<Contact, 'subscribed' | 'snoozedUntil'>}) {
  const status = contactStatus(contact);

  if (status === 'subscribed') {
    return <MailCheck className="h-4 w-4 shrink-0 text-green-600" aria-hidden="true" />;
  }

  if (status === 'snoozed') {
    return <Clock className="h-4 w-4 shrink-0 text-neutral-500" aria-hidden="true" />;
  }

  return <MailX className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />;
}
