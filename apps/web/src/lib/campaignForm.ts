import type {Campaign} from '@plunk/db';
import type {FilterCondition} from '@plunk/shared';

import {EMPTY_EMAIL, type EmailForm, emailFormOf, emailPayload, missingEmailField} from './emailForm';

export interface CampaignForm extends EmailForm {
  audienceType: Campaign['audienceType'];
  /** Only used for a SEGMENT audience. */
  segmentId: string;
  /** Only used for a FILTERED audience, which the API can create but the dashboard can't edit. */
  audienceCondition?: FilterCondition;
}

export const EMPTY_CAMPAIGN: CampaignForm = {...EMPTY_EMAIL, audienceType: 'ALL', segmentId: ''};

export function campaignFormOf(campaign: Campaign): CampaignForm {
  return {
    ...emailFormOf(campaign),
    audienceType: campaign.audienceType,
    segmentId: campaign.segmentId ?? '',
    audienceCondition: (campaign.audienceCondition as FilterCondition | null) ?? undefined,
  };
}

/** The form as the API takes it. */
export function campaignPayload(form: CampaignForm) {
  const {audienceType, segmentId, audienceCondition} = form;
  return {
    ...emailPayload(form),
    audienceType,
    segmentId: audienceType === 'SEGMENT' ? segmentId || undefined : undefined,
    audienceCondition: audienceType === 'FILTERED' ? audienceCondition : undefined,
  };
}

/** What still has to be filled in before the campaign can be saved, if anything. */
export function missingCampaignField(form: CampaignForm): string | null {
  return (
    missingEmailField(form) ?? (form.audienceType === 'SEGMENT' && !form.segmentId ? 'Please select a segment' : null)
  );
}
