import type {Campaign} from '@plunk/db';
import type {CampaignListItem} from '@plunk/types';
import {cn} from '@plunk/ui';
import {Filter, Layers, type LucideIcon, Users} from 'lucide-react';

/** Who a campaign goes to, in words. */
export function audienceLabel(
  {audienceType, type}: Pick<Campaign, 'audienceType' | 'type'>,
  segment: {name: string} | null | undefined,
): string {
  if (audienceType === 'SEGMENT') return segment?.name ?? 'Deleted segment';
  if (audienceType === 'FILTERED') return 'Custom filter';
  return type === 'TRANSACTIONAL' ? 'All contacts' : 'All subscribed contacts';
}

export const AUDIENCE_ICON: Record<Campaign['audienceType'], LucideIcon> = {
  ALL: Users,
  SEGMENT: Layers,
  FILTERED: Filter,
};

export function CampaignAudience({campaign, className}: {campaign: CampaignListItem; className?: string}) {
  const Icon = AUDIENCE_ICON[campaign.audienceType];
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1.5 text-neutral-500', className)}>
      <Icon className="h-3 w-3 shrink-0" />
      <span className="truncate">{audienceLabel(campaign, campaign.segment)}</span>
    </span>
  );
}
