import type {ContactFieldType} from '@plunk/types';
import useSWR from 'swr';

export interface WorkflowField {
  /** A field reference: `contact.email`, `contact.data.plan`, `event.orderId`. */
  field: string;
  type: ContactFieldType;
  category: string;
}

const NO_FIELDS: WorkflowField[] = [];

/** The fields a workflow started by an event can read. */
export function useWorkflowFields(eventName: string | undefined, {enabled = true} = {}) {
  const query = eventName?.trim() ? `?eventName=${encodeURIComponent(eventName.trim())}` : '';
  const {data, isLoading} = useSWR<{typedFields: WorkflowField[]}>(enabled ? `/workflows/fields${query}` : null, {
    revalidateOnFocus: false,
  });

  return {fields: data?.typedFields ?? NO_FIELDS, isLoading};
}

/** Fields by category, in the order the categories first appear. */
export function fieldsByCategory(fields: WorkflowField[]): [string, WorkflowField[]][] {
  const groups = new Map<string, WorkflowField[]>();
  for (const field of fields) {
    groups.set(field.category, [...(groups.get(field.category) ?? []), field]);
  }
  return [...groups];
}
