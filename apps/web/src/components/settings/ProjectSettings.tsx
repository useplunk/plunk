import type {Project} from '@plunk/db';
import {TrackingMode} from '@plunk/db/enums';
import {ProjectSchemas} from '@plunk/shared';
import type {ProjectRecord} from '@plunk/types';
import {
  Button,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItemWithDescription,
  SelectTrigger,
  SelectValue,
} from '@plunk/ui';
import {type ReactNode} from 'react';
import {toast} from 'sonner';

import {useActiveProject} from '../../lib/contexts/ActiveProjectProvider';
import {useConfig} from '../../lib/hooks/useConfig';
import {useEditForm} from '../../lib/hooks/useEditForm';
import {network} from '../../lib/network';
import {FieldMessage} from '../FieldMessage';
import {TRACKING_MODE_LABELS} from '../TrackingOverrideSelect';

import {LanguagePicker} from './LanguagePicker';
import {SettingsPanel} from './SettingsPanel';

/** Settings → General → Project: its name, its tracking and its customers' language. */
export function ProjectSettings({project}: {project: ProjectRecord}) {
  const {updateProject} = useActiveProject();
  const {data: config} = useConfig();

  const {form, set, isDirty, isSaving, submit} = useEditForm({
    saved: {name: project.name, tracking: project.tracking, language: project.language},
    save: async values => {
      updateProject(
        await network.fetch<Project, typeof ProjectSchemas.update>(
          'PATCH',
          `/users/@me/projects/${project.id}`,
          values,
        ),
      );
      toast.success('Project settings updated');
    },
    failedText: 'Couldn’t save your project settings. Try again.',
  });
  const name = ProjectSchemas.update.shape.name.safeParse(form.name);

  return (
    <SettingsPanel title="Project">
      <form
        noValidate
        onSubmit={e => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="divide-y divide-neutral-100 px-6">
          <Field id="project-name" label="Name">
            <Input
              id="project-name"
              placeholder="e.g., Acme"
              value={form.name}
              onChange={e => set({name: e.target.value})}
              aria-invalid={!name.success}
            />
            {!name.success && (
              <FieldMessage error={form.name ? name.error.issues[0]?.message : 'Give your project a name'} />
            )}
          </Field>

          {config?.features.email.trackingToggleEnabled && (
            <Field
              id="project-tracking"
              label="Email tracking"
              hint="Opens and clicks. Templates and campaigns can override it."
            >
              <Select value={form.tracking} onValueChange={(tracking: TrackingMode) => set({tracking})}>
                <SelectTrigger id="project-tracking">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItemWithDescription
                    value={TrackingMode.ENABLED}
                    title={TRACKING_MODE_LABELS[TrackingMode.ENABLED]}
                    description="Track opens and clicks for all emails"
                  />
                  <SelectItemWithDescription
                    value={TrackingMode.DISABLED}
                    title={TRACKING_MODE_LABELS[TrackingMode.DISABLED]}
                    description="No tracking for any emails"
                  />
                  <SelectItemWithDescription
                    value={TrackingMode.MARKETING_ONLY}
                    title={TRACKING_MODE_LABELS[TrackingMode.MARKETING_ONLY]}
                    description="Track only campaigns and templates marked as marketing"
                  />
                </SelectContent>
              </Select>
            </Field>
          )}

          <Field
            id="project-language"
            label="Customer language"
            hint="Unsubscribe and preference pages, and email footers."
          >
            <LanguagePicker id="project-language" value={form.language} onChange={language => set({language})} />
          </Field>
        </div>

        <div className="flex justify-end border-t border-neutral-200 bg-neutral-50 px-6 py-3">
          <Button type="submit" disabled={isSaving || !isDirty || !name.success}>
            {isSaving ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      </form>
    </SettingsPanel>
  );
}

function Field({id, label, hint, children}: {id: string; label: string; hint?: string; children: ReactNode}) {
  return (
    <div className="grid gap-x-8 gap-y-1.5 py-4 sm:grid-cols-[13rem_minmax(0,1fr)] sm:items-center">
      <div>
        <Label htmlFor={id} className="text-sm font-medium text-neutral-900">
          {label}
        </Label>
        {hint && <p className="mt-0.5 text-xs text-neutral-500">{hint}</p>}
      </div>
      <div className="space-y-1.5">{children}</div>
    </div>
  );
}
