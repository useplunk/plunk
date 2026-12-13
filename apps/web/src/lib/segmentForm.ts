import type {Segment} from '@plunk/db';
import {SegmentSchemas} from '@plunk/shared';
import type {FilterCondition, SegmentFilter} from '@plunk/types';

import {pluralize} from './format';
import {network} from './network';

export interface SegmentForm {
  name: string;
  description: string;
  trackMembership: boolean;
  condition: FilterCondition;
}

export const DEFAULT_CONDITION: FilterCondition = {
  logic: 'AND',
  groups: [{filters: [{field: 'subscribed', operator: 'equals', value: true}]}],
};

/** What a newly added filter row starts as. */
export const NEW_FILTER: SegmentFilter = {field: 'email', operator: 'contains', value: ''};

export function segmentToForm(segment: Segment): SegmentForm {
  return {
    name: segment.name,
    description: segment.description ?? '',
    trackMembership: segment.trackMembership,
    condition: (segment.condition as unknown as FilterCondition | null) ?? DEFAULT_CONDITION,
  };
}

/** The most addresses the API takes in one request. */
export const MEMBERS_PER_REQUEST = SegmentSchemas.members.shape.emails._def.maxLength!.value;

export function inBatches<T>(items: T[], size: number): T[][] {
  const batches: T[][] = [];
  for (let start = 0; start < items.length; start += size) batches.push(items.slice(start, start + size));
  return batches;
}

/** Contacts picked for a static segment. Addresses that aren't contacts yet are created. */
export interface NewMember {
  email: string;
  /** Whether a contact created for the address is subscribed. */
  subscribed: boolean;
}

/** Adds contacts to a static segment and says how it went, e.g. "Added 12 contacts (3 new)". */
export async function addSegmentMembers(segmentId: string, members: NewMember[]): Promise<string> {
  let added = 0;
  let created = 0;

  for (const subscribed of [true, false]) {
    const emails = members.filter(member => member.subscribed === subscribed).map(member => member.email);
    for (const batch of inBatches(emails, MEMBERS_PER_REQUEST)) {
      const result = await network.fetch<{added: number; created: number}, typeof SegmentSchemas.members>(
        'POST',
        `/segments/${segmentId}/members`,
        {emails: batch, createMissing: true, subscribed},
      );
      added += result.added;
      created += result.created;
    }
  }

  return `Added ${pluralize(added, 'contact')}${created > 0 ? ` (${created} new)` : ''}`;
}
