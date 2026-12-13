import type {ContactSubscriptionStatus} from '../api/contact.js';

/**
 * Job data for importing contacts from CSV
 * Used by: importQueue worker
 */
export interface ContactImportJobData {
  projectId: string;
  csvData: string; // Base64 encoded CSV content
  filename: string;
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

/**
 * Job data for bulk contact actions (subscribe, unsubscribe, delete)
 * Used by: bulkContactQueue worker
 */
export interface BulkContactActionJobData {
  projectId: string;
  operation: 'subscribe' | 'unsubscribe' | 'delete';
  selector: BulkContactActionSelector;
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

/** What a bulk action job returns: GET /contacts/bulk/:jobId once it completed. */
export interface BulkContactActionResult {
  operation: BulkContactActionJobData['operation'];
  totalRequested: number;
  /** Contacts whose state was actually changed by this run. */
  successCount: number;
  /** Subscribe/unsubscribe only: contacts already in the target state. */
  unchangedCount: number;
  /** Contacts that errored or weren't found (e.g. wrong project). */
  failureCount: number;
  errors: {contactId: string; email: string; error: string}[];
}
