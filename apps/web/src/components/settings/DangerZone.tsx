import type {ProjectRecord} from '@plunk/types';
import {Button, ConfirmDialog} from '@plunk/ui';
import {RotateCcw} from 'lucide-react';
import {type ReactNode, useState} from 'react';
import {toast} from 'sonner';

import {errorText, network} from '../../lib/network';

import {SettingsPanel} from './SettingsPanel';

/** Settings → General → Danger zone: emptying or deleting the project. */
export function DangerZone({project}: {project: ProjectRecord}) {
  const [confirming, setConfirming] = useState<'reset' | 'delete' | null>(null);

  // Both load the dashboard afresh, so nothing that was fetched for the old project is left.
  const reset = async () => {
    try {
      await network.fetch('POST', `/users/@me/projects/${project.id}/reset`);
      toast.success('Project reset. All campaigns, contacts, workflows, templates, and events are gone.');
      setTimeout(() => window.location.reload(), 1500);
    } catch (error) {
      toast.error(errorText(error, 'Couldn’t reset the project. Try again.'));
    }
  };

  const remove = async () => {
    try {
      await network.fetch('DELETE', `/users/@me/projects/${project.id}`);
      window.location.href = '/';
    } catch (error) {
      toast.error(errorText(error, 'Couldn’t delete the project. Try again.'));
    }
  };

  return (
    <SettingsPanel title="Danger zone" tone="danger">
      <div className="divide-y divide-neutral-100 px-6">
        <Action
          title="Reset project data"
          description="Deletes campaigns, contacts, workflows, templates and events. API keys, domains and billing stay."
        >
          <Button type="button" variant="outline" onClick={() => setConfirming('reset')} className="shrink-0">
            Reset data
          </Button>
        </Action>
        <Action
          title="Delete project"
          description={`Permanently deletes this project and everything in it. This can’t be undone.${
            project.subscription ? ' Your subscription will be canceled.' : ''
          }`}
        >
          <Button
            type="button"
            variant="outline"
            onClick={() => setConfirming('delete')}
            className="shrink-0 text-red-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
          >
            Delete project
          </Button>
        </Action>
      </div>

      <ConfirmDialog
        open={confirming === 'reset'}
        onOpenChange={open => !open && setConfirming(null)}
        onConfirm={reset}
        title="Reset project data?"
        description="Every campaign, contact, workflow, template and event in this project is deleted. Your API keys, domains and billing stay as they are."
        icon={RotateCcw}
        confirmPhrase="RESET"
        confirmText="Reset data"
        loadingText="Resetting…"
        variant="destructive"
      />
      <ConfirmDialog
        open={confirming === 'delete'}
        onOpenChange={open => !open && setConfirming(null)}
        onConfirm={remove}
        title={`Delete ${project.name}?`}
        description={`This permanently deletes the project and everything in it${
          project.subscription ? ', and cancels its subscription' : ''
        }. It cannot be undone.`}
        confirmPhrase="DELETE"
        confirmText="Delete project"
        loadingText="Deleting…"
        variant="destructive"
      />
    </SettingsPanel>
  );
}

function Action({title, description, children}: {title: string; description: string; children: ReactNode}) {
  return (
    <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
      <div className="min-w-0">
        <h3 className="text-sm font-medium text-neutral-900">{title}</h3>
        <p className="mt-0.5 text-sm text-pretty text-neutral-500">{description}</p>
      </div>
      {children}
    </div>
  );
}
