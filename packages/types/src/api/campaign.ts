import type {Campaign, EmailStatus, Segment} from '@plunk/db';
import type {PaginatedResponse} from '../common/pagination.js';

/** A campaign as the list endpoint returns it: with its segment, so the list can name the audience. */
export type CampaignListItem = Campaign & {segment: Segment | null};

/**
 * Response shape of GET /campaigns.
 *
 * The list is scoped to unarchived campaigns unless `?archived=true` is passed, so the
 * page needs a second number to decide whether to offer the Archived toggle at all (and
 * what count to put on it). It rides along here rather than widening the shared
 * `PaginatedResponse`, which every other list endpoint returns unchanged.
 */
export type CampaignListResponse = PaginatedResponse<CampaignListItem> & {
  /** Archived campaigns in the project, independent of the current page, search or status filter. */
  archivedCount: number;
};

/**
 * The outcomes stamped on a campaign's email rows, and so answerable as a list rather
 * than only as a count.
 *
 * - `bounced`, `complained`, `unsubscribed`: the ways a campaign loses a recipient -- a
 *   bounce, a spam complaint, or an opt-out (unsubscribe or snooze) made from the email.
 * - `opened`, `clicked`: recipients who engaged, matching `openedCount` and `clickedCount`.
 * - `unopened`: recipients the email was sent to who have neither opened nor clicked it,
 *   and did not bounce or complain. There is no counter for this one, so its `total` is
 *   left out.
 * - `all`: every email the campaign created, whatever happened to it.
 * - `delivered`: recipients SES confirmed delivery to, matching `deliveredCount`.
 */
export type CampaignRecipientType =
  | 'all'
  | 'delivered'
  | 'bounced'
  | 'complained'
  | 'unsubscribed'
  | 'opened'
  | 'clicked'
  | 'unopened';

/**
 * One recipient in one of a campaign's recipient lists: the contact's address and what
 * happened to the one email this campaign sent them.
 *
 * Carries the email's status, event timestamps and counts so a row can say everything
 * about that delivery at a glance. The email body, headers and attachments are left out:
 * they are the same for every recipient and would make every page far heavier to ship.
 */
export interface CampaignRecipient {
  emailId: string;
  contactId: string;
  email: string;
  /**
   * ISO 8601. The timestamp of whatever this list is about: the bounce, complaint, opt-out,
   * first open or first click. For `unopened`, `all` and `delivered`, when the email was
   * sent (or, for an email that never left, when it was created).
   */
  occurredAt: string;
  status: EmailStatus;
  /** ISO 8601 event timestamps for this email; null when the event has not happened. */
  sentAt: string | null;
  deliveredAt: string | null;
  openedAt: string | null;
  clickedAt: string | null;
  bouncedAt: string | null;
  complainedAt: string | null;
  unsubscribedAt: string | null;
  /** How many times the email was opened and its links clicked, counting repeats. */
  opens: number;
  clicks: number;
  /** Why the email failed to send, when it did. */
  error: string | null;
}

/** GET /campaigns/:id/stats. Every rate is a percentage (0-100) of the emails sent. */
export interface CampaignStats {
  totalRecipients: number;
  sentCount: number;
  deliveredCount: number;
  openedCount: number;
  clickedCount: number;
  bouncedCount: number;
  complainedCount: number;
  unsubscribedCount: number;
  openRate: number;
  clickRate: number;
  bounceRate: number;
  deliveryRate: number;
  complaintRate: number;
  unsubscribeRate: number;
}
