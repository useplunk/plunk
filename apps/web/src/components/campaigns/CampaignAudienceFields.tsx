import type {CampaignAudienceType} from '@plunk/db';
import {Label, Select, SelectContent, SelectItemWithDescription, SelectTrigger, SelectValue} from '@plunk/ui';
import Link from 'next/link';

import type {CampaignForm} from '../../lib/campaignForm';
import {formatCount} from '../../lib/format';
import {useSegments} from '../../lib/hooks/useSegments';

import {audienceLabel} from './CampaignAudience';

const REQUIRED = <span className="text-red-500"> *</span>;

/** Who the campaign goes to: everyone, or one segment. */
export function CampaignAudienceFields({form, set}: {form: CampaignForm; set: (patch: Partial<CampaignForm>) => void}) {
  const {data: segments} = useSegments();
  const selected = segments?.find(({id}) => id === form.segmentId);

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="space-y-2">
        <Label htmlFor="audienceType">Audience type{REQUIRED}</Label>
        <Select
          value={form.audienceType}
          onValueChange={(audienceType: CampaignAudienceType) => set({audienceType})}
          required
        >
          <SelectTrigger id="audienceType">
            <SelectValue placeholder="Select audience type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItemWithDescription
              value="ALL"
              title={audienceLabel({audienceType: 'ALL', type: form.type}, null)}
              description={
                form.type === 'TRANSACTIONAL'
                  ? 'Send to all contacts regardless of subscription status'
                  : "Send to everyone who hasn't unsubscribed"
              }
            />
            <SelectItemWithDescription
              value="SEGMENT"
              title="Specific segment"
              description="Target a defined group of contacts"
            />
            {/* Made through the API; offered only where it is already set. */}
            {form.audienceType === 'FILTERED' && (
              <SelectItemWithDescription
                value="FILTERED"
                title="Custom filter"
                description="Contacts matching the filter set through the API"
              />
            )}
          </SelectContent>
        </Select>
      </div>

      {form.audienceType === 'SEGMENT' && (
        <div className="space-y-2">
          <Label htmlFor="segment">Segment{REQUIRED}</Label>
          <Select
            value={form.segmentId}
            onValueChange={segmentId => set({segmentId})}
            disabled={!segments?.length}
            required
          >
            <SelectTrigger id="segment">
              <SelectValue placeholder={segments?.length === 0 ? 'No segments available' : 'Choose a segment'} />
            </SelectTrigger>
            <SelectContent>
              {segments?.map(segment => (
                <SelectItemWithDescription
                  key={segment.id}
                  value={segment.id}
                  title={segment.name}
                  description={`${formatCount(segment.memberCount)} contacts`}
                />
              ))}
            </SelectContent>
          </Select>
          {segments?.length === 0 && (
            <p className="text-sm text-neutral-500">
              No segments found.{' '}
              <Link href="/segments/new" className="underline">
                Create one first
              </Link>
            </p>
          )}
          {selected && (
            <p className="text-sm text-neutral-500">
              <span className="font-medium text-neutral-900">{formatCount(selected.memberCount)} recipients</span> in
              this segment
            </p>
          )}
        </div>
      )}
    </div>
  );
}
