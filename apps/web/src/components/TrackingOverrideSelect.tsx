import {TrackingMode} from '@plunk/db/enums';
import {Label, Select, SelectContent, SelectItemWithDescription, SelectTrigger, SelectValue} from '@plunk/ui';
import {useActiveProject} from '../lib/contexts/ActiveProjectProvider';
import {useConfig} from '../lib/hooks/useConfig';

export const TRACKING_MODE_LABELS: Record<TrackingMode, string> = {
  [TrackingMode.ENABLED]: 'Enabled',
  [TrackingMode.DISABLED]: 'Disabled',
  [TrackingMode.MARKETING_ONLY]: 'Marketing only',
};

const HELP_TEXT = {
  template: 'Applies wherever this template is sent: API calls and workflow steps.',
  campaign: "With tracking off, this campaign's results won't show opens or clicks.",
} as const;

interface TrackingOverrideSelectProps {
  /** null follows the project's tracking mode; true/false overrides it */
  value: boolean | null;
  onChange: (value: boolean | null) => void;
  appliesTo: keyof typeof HELP_TEXT;
}

/**
 * Open and click tracking for a single template or campaign. Hidden when the instance has no
 * no-tracking configuration set, like the project setting it overrides.
 */
export function TrackingOverrideSelect({value, onChange, appliesTo}: TrackingOverrideSelectProps) {
  const {data: config} = useConfig();
  const {activeProject} = useActiveProject();

  if (!config?.features.email.trackingToggleEnabled) {
    return null;
  }

  const projectMode = activeProject?.tracking ?? TrackingMode.ENABLED;
  const selected = value === null ? 'project' : value ? 'on' : 'off';

  return (
    <div className="-mx-6 grid gap-x-4 gap-y-2 border-t border-neutral-100 px-6 pt-5 md:grid-cols-2 md:items-center">
      <div>
        <Label htmlFor="tracking">Open and click tracking</Label>
        <p id="tracking-hint" className="mt-0.5 text-xs text-neutral-500">
          {HELP_TEXT[appliesTo]}
        </p>
      </div>
      <Select value={selected} onValueChange={v => onChange(v === 'project' ? null : v === 'on')}>
        <SelectTrigger id="tracking" aria-describedby="tracking-hint">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItemWithDescription
            value="project"
            title={`Project setting (${TRACKING_MODE_LABELS[projectMode]})`}
            description="Changes along with the project"
          />
          <SelectItemWithDescription value="on" title="Track" description="Track opens and clicks" />
          <SelectItemWithDescription
            value="off"
            title="Don't track"
            description="No tracking pixel or link rewriting"
          />
        </SelectContent>
      </Select>
    </div>
  );
}
