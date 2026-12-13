import type {WorkflowStep} from '@plunk/db';
import {type Json, jsonEqual, type WorkflowSchemas} from '@plunk/shared';
import type {WorkflowWithDetails} from '@plunk/types';
import {Button, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, Input, Label} from '@plunk/ui';
import {type FormEvent, type ReactNode, useState} from 'react';
import {toast} from 'sonner';

import {errorText, network} from '../../../lib/network';
import {configProblems, stepConfig, type WorkflowStepDetails} from '../../../lib/workflowGraph';
import {STEP_TYPES} from '../stepTypes';

export interface StepDialogProps {
  step: WorkflowStepDetails;
  workflow: WorkflowWithDetails;
  onClose: () => void;
  onSaved: () => void;
}

/** The settings of one step: its name, and the fields its type adds. */
export function StepDialog({
  step,
  workflow,
  onClose,
  onSaved,
  config,
  templateId,
  problem,
  children,
}: StepDialogProps & {
  /** The step's settings as the fields have them now. */
  config: Json;
  templateId?: string;
  /** Why the settings can't be saved as they are. */
  problem?: string | false | null;
  children: ReactNode;
}) {
  const [name, setName] = useState(step.name);
  const [initialConfig] = useState(config);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const {label, description} = STEP_TYPES[step.type];

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (problem) {
      toast.error(problem);
      return;
    }

    // While contacts are in the workflow the API refuses new settings but still allows a rename, so
    // settings are only sent when they changed. A step without settings saves the proposed ones, even
    // when those need nothing filled in (an exit's reason).
    const configChanged =
      !jsonEqual(config, initialConfig) ||
      configProblems(step).length > 0 ||
      Object.keys(stepConfig(step)).length === 0;

    setIsSubmitting(true);
    try {
      await network.fetch<WorkflowStep, typeof WorkflowSchemas.updateStep>(
        'PATCH',
        `/workflows/${workflow.id}/steps/${step.id}`,
        {name, ...(configChanged && {config, templateId})},
      );
      toast.success('Step updated');
      onClose();
      onSaved();
    } catch (error) {
      toast.error(errorText(error, 'Couldn’t save the step. Try again.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit {label.toLowerCase()}</DialogTitle>
          <p className="text-sm text-neutral-500 mt-1">{description}</p>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <Label htmlFor="editStepName">Step name</Label>
            <Input
              id="editStepName"
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              required
              placeholder="e.g., Send welcome email"
              className="mt-1.5"
            />
          </div>

          {children}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving…' : 'Save changes'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
