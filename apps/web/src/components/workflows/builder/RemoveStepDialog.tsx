import {ConfirmDialog} from '@plunk/ui';
import {useState} from 'react';

import {pluralize} from '../../../lib/format';
import {reachableSteps, type WorkflowStepDetails} from '../../../lib/workflowGraph';
import {STEP_TYPES} from '../stepTypes';

/** Removes a step, and asks what happens to the steps after it when there is a choice. */
export function RemoveStepDialog({
  step,
  steps,
  onConfirm,
  onClose,
}: {
  step: WorkflowStepDetails;
  steps: WorkflowStepDetails[];
  /** `keepFollowing` connects the step before it to the step after it instead of deleting what follows. */
  onConfirm: (options: {keepFollowing: boolean; deletedCount: number}) => Promise<void>;
  onClose: () => void;
}) {
  const following = reachableSteps(steps, step.id).filter(other => other.id !== step.id);
  const hasFollowing = following.length > 0;
  // A condition has several steps after it, so none of them can take its place.
  const canKeepFollowing = hasFollowing && step.type !== 'CONDITION';
  const [keepFollowing, setKeepFollowing] = useState(canKeepFollowing);

  const followingText = pluralize(following.length, 'downstream step');
  const deletedCount = keepFollowing ? 1 : following.length + 1;

  return (
    <ConfirmDialog
      open
      onOpenChange={open => !open && onClose()}
      onConfirm={() => onConfirm({keepFollowing, deletedCount})}
      title={`Remove ${step.name}?`}
      description={
        canKeepFollowing
          ? 'Choose what happens to the steps after it.'
          : hasFollowing
            ? `A condition can't be lifted out of the flow, so its ${followingText} across every branch are deleted with it. This can't be undone.`
            : "This step is removed from the workflow. This can't be undone."
      }
      details={
        canKeepFollowing ? (
          <div role="radiogroup" className="space-y-2">
            <RemoveOption
              selected={keepFollowing}
              onSelect={() => setKeepFollowing(true)}
              title="Remove from flow"
              description="Connects the step before it straight to the step after it. The rest of the workflow is kept."
            />
            <RemoveOption
              selected={!keepFollowing}
              onSelect={() => setKeepFollowing(false)}
              title={`Delete with ${followingText}`}
              description="Removes this step and everything below it. This can't be undone."
              destructive
            />
          </div>
        ) : hasFollowing ? (
          <ul className="max-h-36 divide-y divide-neutral-100 overflow-y-auto rounded-lg border border-neutral-200 text-sm">
            {following.map(other => (
              <li key={other.id} className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="truncate text-neutral-900">{other.name}</span>
                <span className="shrink-0 text-xs text-neutral-500">{STEP_TYPES[other.type].label}</span>
              </li>
            ))}
          </ul>
        ) : undefined
      }
      confirmText={
        keepFollowing ? 'Remove from flow' : deletedCount > 1 ? `Delete ${deletedCount} steps` : 'Delete step'
      }
      loadingText={keepFollowing ? 'Removing…' : 'Deleting…'}
      variant={keepFollowing ? 'default' : 'destructive'}
    />
  );
}

function RemoveOption({
  selected,
  onSelect,
  title,
  description,
  destructive = false,
}: {
  selected: boolean;
  onSelect: () => void;
  title: string;
  description: string;
  destructive?: boolean;
}) {
  const selectedStyles = destructive ? 'border-red-300 bg-red-50/60' : 'border-neutral-900 bg-neutral-50';
  const dotStyles = destructive ? 'border-red-600 bg-red-600' : 'border-neutral-900 bg-neutral-900';

  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors ${
        selected ? selectedStyles : 'border-neutral-200 hover:border-neutral-300'
      }`}
    >
      <span
        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
          selected ? dotStyles : 'border-neutral-300 bg-white'
        }`}
      >
        {selected && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-medium text-neutral-900">{title}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-neutral-500">{description}</span>
      </span>
    </button>
  );
}
