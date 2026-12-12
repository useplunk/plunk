import {DASHBOARD_URI} from '../app/constants.js';

import {withSourceEmail} from './EmailHeaderService.js';

/** Keys a template always gets from the system. Contact data may never be saved under them. */
export const RESERVED_DATA_KEYS = ['plunk_id', 'plunk_email', 'id', 'email', 'unsubscribeUrl', 'subscribeUrl', 'manageUrl'];

/**
 * A field sent as `{value, persistent: false}` is used for this one email or event and never
 * saved on the contact.
 */
export function isTransientValue(value: unknown): value is {value: unknown; persistent: false} {
  return typeof value === 'object' && value !== null && 'value' in value && 'persistent' in value && value.persistent === false;
}

/** The payload as templates and workflows see it: transient fields unwrapped to their value. */
export function decodePayload(data: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(data).map(([key, value]) => [key, isTransientValue(value) ? value.value : value]));
}

/** The hosted pages that change a contact's subscription, attributed to an email when given. */
export function listManagementUrls(contactId: string, sourceEmailId?: string) {
  const page = (path: string) => withSourceEmail(`${DASHBOARD_URI}/${path}/${contactId}`, sourceEmailId);

  return {
    unsubscribeUrl: page('unsubscribe'),
    subscribeUrl: page('subscribe'),
    manageUrl: page('manage'),
  };
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/**
 * Everything `{{...}}` can name in a subject, body or webhook: the contact's data and the
 * event's data at the top level and under `data.` and `event.`, plus the system variables,
 * which nothing in either can override.
 */
export function templateVariables(
  contact: {id: string; email: string; data: unknown},
  options: {event?: unknown; transient?: Record<string, unknown>; sourceEmailId?: string} = {},
): Record<string, unknown> {
  // Per-email fields may not stand in for a system key, under `data.` either. `id` is left
  // out: top-level `{{id}}` is always the contact, but `{{data.id}}` has always been the request's.
  const transient = Object.fromEntries(
    Object.entries(decodePayload(options.transient ?? {})).filter(
      ([key]) => key === 'id' || !RESERVED_DATA_KEYS.includes(key),
    ),
  );
  const contactData = asRecord(contact.data);
  const data = {
    plunk_id: contact.id,
    plunk_email: contact.email,
    ...contactData,
    locale: contactData.locale ?? null,
    ...transient,
  };
  const event = asRecord(options.event);

  return {
    ...data,
    ...event,
    plunk_id: contact.id,
    plunk_email: contact.email,
    id: contact.id,
    email: contact.email,
    data,
    // Only where there is an event (workflows); elsewhere a contact field named `event` keeps its name
    ...(options.event !== undefined && {event}),
    ...listManagementUrls(contact.id, options.sourceEmailId),
  };
}
