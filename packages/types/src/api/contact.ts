/**
 * How long a recipient asked to stop receiving email for.
 *
 * A fixed set rather than an arbitrary date because the endpoint that accepts it is
 * unauthenticated -- the recipient-facing snooze page -- so the range of states a stranger
 * can put a contact into stays small and reviewable. Operators who need an arbitrary date
 * resubscribe or unsubscribe through the authenticated API instead.
 *
 * Values are the wire format: they appear in the request body, in the `duration` field of the
 * `contact.unsubscribed` event, and as i18n key suffixes (`pages.snooze.duration.<value>`).
 */
export const SNOOZE_DURATIONS = ['2_weeks', '1_month', '6_months', '1_year'] as const;

export type SnoozeDuration = (typeof SNOOZE_DURATIONS)[number];

/**
 * The subscription states the dashboard shows and filters on.
 *
 * Derived, not stored: `snoozed` is `subscribed = false` with a `snoozedUntil` set.
 * Storing it would mean a third state every send path had to learn about.
 */
export const CONTACT_SUBSCRIPTION_STATUSES = ['subscribed', 'snoozed', 'unsubscribed'] as const;

export type ContactSubscriptionStatus = (typeof CONTACT_SUBSCRIPTION_STATUSES)[number];

export type ContactFieldType = 'string' | 'number' | 'boolean' | 'date';

/**
 * A field the segment builder, workflow conditions and template editor can filter or
 * interpolate on: a `Contact` column (`email`, `subscribed`, ...) or a key inside the
 * `Contact.data` JSON, in which case `field` is `data.<key>`.
 */
export interface ContactField {
  field: string;
  type: ContactFieldType;
  /**
   * Rounded percentage of the project's contacts carrying this field. `null` for a key
   * that was written after the last background scan and has not been measured yet.
   */
  coverage: number | null;
}

export interface ContactFieldsResponse {
  fields: ContactField[];
  count: number;
  /** True while the project has never been scanned, so custom fields may still be missing. */
  pending: boolean;
}

/** GET /contacts/fields/:field/usage. While anything uses the field, it can't be deleted. */
export interface ContactFieldUsage {
  usedInSegments: {id: string; name: string}[];
  usedInCampaigns: {id: string; name: string}[];
  contactCount: number;
  canDelete: boolean;
}

/** GET /events/:eventName/usage */
export interface EventUsage {
  usedInSegments: {id: string; name: string}[];
  usedInWorkflows: {id: string; name: string}[];
  totalCount: number;
  uniqueContacts: number;
  canDelete: boolean;
}

/** What the hosted subscription pages know about a contact: GET /contacts/public/:id */
export interface PublicContact {
  id: string;
  email: string;
  subscribed: boolean;
  /** While a snooze is running; null for a plain subscribe/unsubscribe state. */
  snoozedUntil: Date | string | null;
  /** The sender's project name, printed inside the page copy ("emails from {projectName}"). */
  projectName: string;
  /** The contact's own locale, region included (`en-GB`), or the project's language. */
  language: string;
}

/** A contact job's state, while it runs and after: GET /contacts/import/:jobId and /contacts/bulk/:jobId */
export interface ContactJobStatus<Result> {
  id?: string;
  state: string;
  /** Percent done */
  progress: number;
  result: Result | null;
  failedReason?: string;
}

/** What an import job returns: GET /contacts/import/:jobId once it completed. */
export interface ContactImportResult {
  totalRows: number;
  successCount: number;
  createdCount: number;
  updatedCount: number;
  failureCount: number;
  errors: {row: number; email: string; error: string}[];
}

/**
 * Selector describing which contacts a bulk action should target.
 * - `ids`: explicit list, hard-capped at 1000.
 * - `query`: every contact matching the filter, optionally excluding specific ids.
 *   Snapshot semantics: the worker iterates current matches at execution time, so
 *   contacts created after the job is queued may or may not be included.
 */
export type BulkContactActionSelector =
  | {mode: 'ids'; contactIds: string[]}
  | {
      mode: 'query';
      /**
       * Mirrors the contacts list filters. `status` is the current facet; `subscribed` is the
       * legacy boolean, kept for API callers that predate snoozing and ignored when `status` is set.
       */
      filter: {search?: string; status?: ContactSubscriptionStatus; subscribed?: boolean};
      excludeIds?: string[];
    };

/** What a bulk action job returns: GET /contacts/bulk/:jobId once it completed. */
export interface BulkContactActionResult {
  operation: 'subscribe' | 'unsubscribe' | 'delete';
  totalRequested: number;
  /** Contacts whose state was actually changed by this run. */
  successCount: number;
  /** Subscribe/unsubscribe only: contacts already in the target state. */
  unchangedCount: number;
  /** Contacts that errored or weren't found (e.g. wrong project). */
  failureCount: number;
  errors: {contactId: string; email: string; error: string}[];
}
