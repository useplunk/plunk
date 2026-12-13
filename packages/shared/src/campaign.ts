import type {CampaignStatus} from '@plunk/db';

/**
 * Statuses a campaign may be archived from.
 *
 * SCHEDULED and SENDING are excluded deliberately: archiving hides a campaign from the
 * default list, and both of those still need the operator's attention -- one is about to
 * send, the other is mid-flight -- so hiding them would let a campaign change state, and
 * potentially fail, out of sight. Restoring is unrestricted; it only ever reveals.
 */
export const ARCHIVABLE_CAMPAIGN_STATUSES: readonly CampaignStatus[] = ['DRAFT', 'SENT', 'CANCELLED'];
