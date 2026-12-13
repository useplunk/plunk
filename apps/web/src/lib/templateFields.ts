import {SYSTEM_VARIABLES} from '@plunk/shared';

import type {ContactField} from './hooks/useContacts';

/** Filled in at send time, whatever a contact's data holds. */
export const SYSTEM_FIELDS: ContactField[] = [...SYSTEM_VARIABLES, 'locale'].map(field => ({
  field,
  type: 'string',
  coverage: 100,
}));

/**
 * The project's fields that a template can name. The contact's own columns (`subscribed`,
 * `createdAt`) are left out: conditions can read them, but sending does not fill them in.
 */
export function customTemplateFields(contactFields: ContactField[]): ContactField[] {
  return contactFields.filter(({field}) => field.startsWith('data.'));
}
