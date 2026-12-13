import type {Campaign} from '@plunk/db';
import type {CampaignListItem} from '@plunk/types';
import {cn} from '@plunk/ui';
import {Filter, Users} from 'lucide-react';

/** Who a campaign goes to, in words. */
export function audienceLabel(
  {audienceType, type}: Pick<Campaign, 'audienceType' | 'type'>,
  segment: {name: string} | null | undefined,
): string {
  if (audienceType === 'SEGMENT') return segment?.name ?? 'Deleted segment';
  if (audienceType === 'FILTERED') return 'Custom filter';
  return type === 'TRANSACTIONAL' ? 'All contacts' : 'All subscribed contacts';
}

export function CampaignAudience({campaign, className}: {campaign: CampaignListItem; className?: string}) {
  const Icon = campaign.audienceType === 'FILTERED' ? Filter : Users;
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1.5 text-neutral-500', className)}>
      <Icon className="h-3 w-3 shrink-0" />
      <span className="truncate">{audienceLabel(campaign, campaign.segment)}</span>
    </span>
  );
}
