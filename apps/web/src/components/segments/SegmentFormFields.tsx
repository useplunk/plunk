import {Card, CardContent, CardDescription, CardHeader, CardTitle, Checkbox, Input, Label} from '@plunk/ui';

import type {SegmentForm} from '../../lib/segmentForm';

import {SegmentFilterBuilder} from './SegmentFilterBuilder';

/** What a segment is called and, for a dynamic one, who is in it. */
export function SegmentFormFields({
  form,
  set,
  isDynamic,
  segmentId,
}: {
  form: SegmentForm;
  set: (patch: Partial<SegmentForm>) => void;
  isDynamic: boolean;
  /** The segment being edited, which can't filter on itself. */
  segmentId?: string;
}) {
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Segment details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="name">
              Segment name
              <span className="text-red-500"> *</span>
            </Label>
            <Input
              id="name"
              type="text"
              value={form.name}
              onChange={e => set({name: e.target.value})}
              required
              placeholder="e.g., Active pro users"
              maxLength={100}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="description">Description</Label>
            <Input
              id="description"
              type="text"
              value={form.description}
              onChange={e => set({description: e.target.value})}
              placeholder="e.g., Users on the pro plan who were active in the last 30 days"
              maxLength={500}
            />
          </div>

          <div className="flex items-start gap-3 p-4 bg-neutral-50 rounded-lg border border-neutral-200">
            <Checkbox
              id="trackMembership"
              checked={form.trackMembership}
              onCheckedChange={checked => set({trackMembership: checked === true})}
              className="mt-0.5"
            />
            <div className="flex-1">
              <Label htmlFor="trackMembership" className="font-medium cursor-pointer">
                Track membership changes
              </Label>
              <p className="text-xs text-neutral-500 mt-1">
                When enabled, segment entry and exit events will be tracked for use in workflows and analytics
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {isDynamic && (
        <Card>
          <CardHeader>
            <CardTitle>Filter conditions</CardTitle>
            <CardDescription>Build complex audience filters with AND/OR logic</CardDescription>
          </CardHeader>
          <CardContent>
            <SegmentFilterBuilder
              condition={form.condition}
              onChange={condition => set({condition})}
              currentSegmentId={segmentId}
            />
          </CardContent>
        </Card>
      )}
    </>
  );
}
