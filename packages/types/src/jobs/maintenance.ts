/**
 * Job data for updating segment membership counts
 * Used by: segmentCountQueue worker
 */
export interface SegmentCountJobData {
  projectId?: string; // Optional: if provided, only update this project's segments
}

/**
 * Job data for domain verification checks
 * Used by: domainVerificationQueue worker
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface DomainVerificationJobData {
  // Empty - processes all domains
}

/**
 * Job data for cleaning up old API request logs
 * Used by: apiRequestCleanupQueue worker
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface ApiRequestCleanupJobData {
  // Empty - cleans up old API request logs
}

/**
 * Job data for cleaning up expired idempotency keys
 * Used by: idempotencyKeyCleanupQueue worker
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface IdempotencyKeyCleanupJobData {
  // Empty - cleans up all keys past their expiresAt
}

/**
 * Job data for clearing the rendered HTML body of old emails
 * Used by: emailBodyCleanupQueue worker
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface EmailBodyCleanupJobData {
  // Empty - clears bodies for every email past the retention window
}

/**
 * Job data for resubscribing contacts whose snooze has run out
 * Used by: snoozeSweepQueue worker
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface SnoozeSweepJobData {
  // Empty - sweeps every contact whose snoozedUntil has passed
}

/**
 * Job data for re-queueing scheduled transactional emails whose time has passed
 * Used by: scheduledEmailSweepQueue worker
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface ScheduledEmailSweepJobData {
  // Empty - sweeps every email still SCHEDULED past its scheduledFor
}

/**
 * Job data for measuring the coverage and type of a project's custom contact fields
 * Used by: contactFieldsQueue worker
 */
export interface ContactFieldsJobData {
  projectId: string;
}

/**
 * Job data for the daily API key expiry reminder
 * Used by: apiKeyExpiryQueue worker
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface ApiKeyExpiryJobData {
  // Empty - warns admins about keys that expire within 7 days
}
