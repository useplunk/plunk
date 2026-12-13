import type {Campaign, Template} from '@plunk/db';
import type {ParsedUrlQuery} from 'querystring';

import {type CampaignForm, campaignFormOf} from './campaignForm';
import {emailFormOf} from './emailForm';
import {network} from './network';

export type CampaignSourceKind = 'template' | 'campaign';

/** What a new campaign can take over from a template or an earlier campaign. */
export type CopyableField = 'subject' | 'body' | 'from' | 'fromName' | 'replyTo' | 'audience';

const AUDIENCE_FIELDS = ['audienceType', 'segmentId', 'audienceCondition'];

/** The create page, set to start from an existing template or campaign. Read back by `loadCampaignSource`. */
export function createCampaignUrl(kind: CampaignSourceKind, id: string, fields: CopyableField[]): string {
  return `/campaigns/create?${new URLSearchParams({source: kind, id, copy: fields.join(',')}).toString()}`;
}

/** The values a create page address asks to copy, or null when it starts from nothing. */
export async function loadCampaignSource({source, id, copy}: ParsedUrlQuery): Promise<Partial<CampaignForm> | null> {
  if (typeof id !== 'string') return null;

  const original =
    source === 'template'
      ? emailFormOf(await network.fetch<Template>('GET', `/templates/${id}`))
      : campaignFormOf((await network.fetch<{data: Campaign}>('GET', `/campaigns/${id}`)).data);

  const asked = typeof copy === 'string' ? copy.split(',') : [];
  const fields = new Set(asked.flatMap(field => (field === 'audience' ? AUDIENCE_FIELDS : field)));
  const copied = Object.fromEntries(Object.entries(original).filter(([field]) => fields.has(field)));
  return {...copied, name: original.name};
}
