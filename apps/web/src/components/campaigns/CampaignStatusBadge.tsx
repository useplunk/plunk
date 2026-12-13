import type {CampaignStatus} from '@plunk/db';
import {Badge} from '@plunk/ui';

const STATUSES: Record<CampaignStatus, {label: string; variant: 'neutral' | 'default' | 'success'}> = {
  DRAFT: {label: 'Draft', variant: 'neutral'},
  SCHEDULED: {label: 'Scheduled', variant: 'default'},
  SENDING: {label: 'Sending', variant: 'default'},
  SENT: {label: 'Sent', variant: 'success'},
  CANCELLED: {label: 'Cancelled', variant: 'neutral'},
};

/** For the status filters, in the order a campaign goes through them. */
export const CAMPAIGN_STATUS_OPTIONS = Object.entries(STATUSES).map(([value, {label}]) => ({value, label}));

export function CampaignStatusBadge({status}: {status: CampaignStatus}) {
  const {label, variant} = STATUSES[status];
  return (
    <Badge variant={variant} className="shrink-0">
      {label}
    </Badge>
  );
}
