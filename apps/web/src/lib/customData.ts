import {type Json, jsonEqual} from '@plunk/shared';

/** A contact's custom fields. Values set through the API can be any JSON. */
export type CustomData = Record<string, Json>;

/** A value typed as text: numbers, true and false are stored as such, anything else as text. */
export function parseCustomValue(text: string): string | number | boolean {
  if (text === 'true') return true;
  if (text === 'false') return false;
  return text.trim() !== '' && !isNaN(Number(text)) ? Number(text) : text;
}

/**
 * What to send to turn saved custom data into the edited data. The API merges what it gets into what
 * is stored: a field left out stays as it is, and null removes it.
 */
export function customDataChanges(saved: CustomData, edited: CustomData): CustomData {
  const changes: CustomData = {};
  for (const [key, value] of Object.entries(edited)) {
    if (!jsonEqual(value, saved[key])) changes[key] = value === '' ? null : value;
  }
  for (const key of Object.keys(saved)) {
    if (!(key in edited)) changes[key] = null;
  }
  return changes;
}
