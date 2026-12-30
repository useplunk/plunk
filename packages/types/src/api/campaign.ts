import type {Campaign, Segment} from '@plunk/db';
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
 * The ways a campaign can lose a recipient that are stamped on the email row, and so
 * answerable as a list rather than only as a count: a bounce, a spam complaint, or an
 * opt-out (unsubscribe or snooze) made from the campaign email.
 */
export type CampaignRecipientType = 'bounced' | 'complained' | 'unsubscribed';

/**
 * One recipient in a campaign's bounce, complaint or unsubscribe list.
 *
 * Deliberately narrow: this feeds a list whose job is to answer "who", so it carries the
 * address, when it happened, and the ids needed to open the contact. The email body and
 * headers are not part of that question and would make every page far heavier to ship.
 */
export interface CampaignRecipient {
  emailId: string;
  contactId: string;
  email: string;
  /** ISO 8601. The bounce, complaint or opt-out timestamp, whichever list this is. */
  occurredAt: string;
}

/**
 * GET /campaigns/:id/stats. Every rate is a percentage (0-100) of the emails sent, except
 * the open and click rates, which leave out the untracked ones.
 */
export interface CampaignStats {
  totalRecipients: number;
  sentCount: number;
  /** Sent emails that went out without open and click tracking */
  untrackedCount: number;
  deliveredCount: number;
  openedCount: number;
  clickedCount: number;
  bouncedCount: number;
  complainedCount: number;
  unsubscribedCount: number;
  /** Null when emails were sent and none was tracked */
  openRate: number | null;
  clickRate: number | null;
  bounceRate: number;
  deliveryRate: number;
  complaintRate: number;
  unsubscribeRate: number;
}
