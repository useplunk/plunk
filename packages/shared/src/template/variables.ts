function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/** What every template can name whatever the contact's data holds. */
export const SYSTEM_VARIABLES = ['id', 'email', 'unsubscribeUrl', 'subscribeUrl', 'manageUrl'] as const;

/** Keys a template always gets from the system. Contact data may never be saved under them. */
export const RESERVED_DATA_KEYS: readonly string[] = ['plunk_id', 'plunk_email', ...SYSTEM_VARIABLES];

/** The hosted pages where a contact changes their own subscription. */
export interface ListManagementUrls {
  unsubscribeUrl: string;
  subscribeUrl: string;
  manageUrl: string;
}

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

/**
 * Everything `{{...}}` can name in a subject, body or webhook: the contact's data and the
 * event's data at the top level and under `data.` and `event.`, plus the system variables,
 * which nothing in either can override.
 */
export function templateVariables(
  contact: {id: string; email: string; data: unknown},
  urls: ListManagementUrls,
  options: {event?: unknown; transient?: Record<string, unknown>} = {},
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
    ...urls,
  };
}
