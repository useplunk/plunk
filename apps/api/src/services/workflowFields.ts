import type {Prisma} from '@plunk/db';

interface FieldContact {
  email: string;
  subscribed: boolean;
  data: Prisma.JsonValue;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/**
 * What a workflow field reference (a condition's field, a throttle key) can read:
 * - `contact.email`, `contact.subscribed`
 * - `data.<key>`: the contact's custom data
 * - `event.<key>`, or its older alias `workflow.<key>`: the data of the event that started the run
 */
export function workflowFieldData(contact: FieldContact | null, context: unknown): Record<string, unknown> {
  const event = asRecord(context);

  return {
    contact: contact ? {email: contact.email, subscribed: contact.subscribed} : {},
    data: asRecord(contact?.data),
    workflow: event,
    event,
  };
}

/** Reads a dotted field reference from `workflowFieldData`. `contact.data.X` is accepted for `data.X`. */
export function resolveField(field: string, data: Record<string, unknown>): unknown {
  const normalized = field.startsWith('contact.data.') ? field.substring('contact.'.length) : field;
  let value: unknown = data;

  for (const part of normalized.split('.')) {
    if (value && typeof value === 'object' && part in value) {
      value = (value as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }

  return value;
}
