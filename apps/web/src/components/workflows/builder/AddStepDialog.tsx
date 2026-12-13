import {Button, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@plunk/ui';
import {useState} from 'react';

import type {WorkflowStepDetails} from '../../../lib/workflowGraph';
import {ADDABLE_STEP_TYPES, STEP_TYPES, type StepType} from '../stepTypes';

/** Picks what comes next: a new step of some type, or a disconnected step that already exists. */
export function AddStepDialog({
  isBetweenSteps,
  existing,
  onCreate,
  onConnect,
  onClose,
}: {
  isBetweenSteps: boolean;
  /** Disconnected steps that can be attached here, so a disconnect isn't a one-way door. */
  existing: WorkflowStepDetails[];
  onCreate: (type: StepType) => Promise<void>;
  onConnect: (stepId: string) => Promise<void>;
  onClose: () => void;
}) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submit = async (action: Promise<void>) => {
    setIsSubmitting(true);
    await action;
    setIsSubmitting(false);
  };

  // An exit ends the path, so it can never sit between two steps.
  const types = ADDABLE_STEP_TYPES.filter(type => !(isBetweenSteps && type === 'EXIT'));

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isBetweenSteps ? 'Insert step' : 'Add step'}</DialogTitle>
        </DialogHeader>
        {isBetweenSteps && (
          <p className="text-sm text-neutral-600">
            The new step is placed between these two steps. The connection below it is kept.
          </p>
        )}
        <div className="grid grid-cols-2 gap-3 py-4">
          {types.map(type => {
            const {icon: Icon, label, color, background} = STEP_TYPES[type];
            return (
              <button
                key={type}
                type="button"
                disabled={isSubmitting}
                onClick={() => void submit(onCreate(type))}
                className="flex flex-col items-center gap-2 p-4 rounded-lg border border-neutral-200 hover:border-neutral-400 hover:bg-neutral-50 transition-colors group disabled:opacity-50"
              >
                <div
                  className="w-12 h-12 rounded-lg flex items-center justify-center transition-transform group-hover:scale-110"
                  style={{backgroundColor: background}}
                >
                  <Icon className="h-6 w-6" style={{color}} />
                </div>
                <span className="text-sm font-medium text-neutral-900">{label}</span>
              </button>
            );
          })}
        </div>

        {existing.length > 0 && (
          <div className="border-t border-neutral-200 pt-4">
            <p className="text-xs font-medium text-neutral-500 mb-2">Or connect to a disconnected step</p>
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {existing.map(step => {
                const {icon: Icon, label, color} = STEP_TYPES[step.type];
                return (
                  <button
                    key={step.id}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void submit(onConnect(step.id))}
                    className="w-full flex items-center gap-2.5 p-2.5 rounded-lg border border-neutral-200 hover:border-neutral-400 hover:bg-neutral-50 transition-colors text-left disabled:opacity-50"
                  >
                    <Icon className="h-4 w-4 shrink-0" style={{color}} />
                    <span className="text-sm text-neutral-900 truncate flex-1">{step.name}</span>
                    <span className="text-xs text-neutral-500 shrink-0">{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
