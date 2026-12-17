/** Contact events Plunk records itself when a subscription changes. */
export const SUBSCRIPTION_EVENTS = ['contact.subscribed', 'contact.unsubscribed'] as const;

/**
 * Whether Plunk records events under this name itself, so a customer can neither track nor delete
 * them: `email.*`, the subscription events, and `segment.<slug>.entry` and `.exit`. Anything else,
 * `contact.created` included, is a customer's own event.
 */
export function isReservedEvent(name: string): boolean {
  return (
    name.startsWith('email.') ||
    (SUBSCRIPTION_EVENTS as readonly string[]).includes(name) ||
    (name.startsWith('segment.') && (name.endsWith('.entry') || name.endsWith('.exit')))
  );
}

/**
 * What a segment can filter on as `email.<activity>`, in verb and past-tense form. Not every
 * recorded `email.*` event is one: `email.received` is mail the contact sent.
 */
export const EMAIL_ACTIVITIES = [
  'sent',
  'delivery',
  'delivered',
  'open',
  'opened',
  'click',
  'clicked',
  'bounce',
  'bounced',
  'complaint',
  'complained',
] as const;

export type EmailActivity = (typeof EMAIL_ACTIVITIES)[number];

export function isEmailActivity(value: string): value is EmailActivity {
  return (EMAIL_ACTIVITIES as readonly string[]).includes(value);
}
