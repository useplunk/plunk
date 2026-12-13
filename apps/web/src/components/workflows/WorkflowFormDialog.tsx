import type {Workflow} from '@plunk/db';
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Textarea,
} from '@plunk/ui';
import {type FormEvent, useState} from 'react';

import {
  DEFAULT_ENTRY_RULE,
  entryRuleError,
  entryRuleOf,
  entryRulePayload,
  type EntryRulePayload,
  WorkflowEntryRules,
} from '../WorkflowEntryRules';

import {EventNameInput} from './EventNameInput';

export interface WorkflowFormValues extends EntryRulePayload {
  name: string;
  description?: string;
  eventName: string;
}

interface WorkflowFormDialogProps {
  /** The workflow to edit; without one, the form starts a new workflow. */
  workflow?: Workflow;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: WorkflowFormValues) => Promise<void>;
}

/** A workflow's name, what starts it and how often a contact may enter. */
export function WorkflowFormDialog({open, onOpenChange, ...form}: WorkflowFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>{form.workflow ? 'Workflow settings' : 'Create new workflow'}</DialogTitle>
        </DialogHeader>
        {/* Mounted with the dialog, so every opening starts from what is saved. */}
        <WorkflowForm {...form} onCancel={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

const REQUIRED = <span className="text-red-500"> *</span>;

function WorkflowForm({
  workflow,
  onSubmit,
  onCancel,
}: Pick<WorkflowFormDialogProps, 'workflow' | 'onSubmit'> & {onCancel: () => void}) {
  const trigger = workflow?.triggerConfig as {eventName?: string} | null | undefined;
  const [name, setName] = useState(workflow?.name ?? '');
  const [description, setDescription] = useState(workflow?.description ?? '');
  const [eventName, setEventName] = useState(trigger?.eventName ?? '');
  const [entryRule, setEntryRule] = useState(() => (workflow ? entryRuleOf(workflow) : DEFAULT_ENTRY_RULE));
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await onSubmit({
        name,
        description: description || undefined,
        eventName: eventName.trim(),
        ...entryRulePayload(entryRule),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="workflowName">Name{REQUIRED}</Label>
        <Input
          id="workflowName"
          type="text"
          value={name}
          onChange={e => setName(e.target.value)}
          required
          placeholder="e.g., Welcome sequence"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="workflowDescription">Description</Label>
        <Textarea
          id="workflowDescription"
          value={description}
          onChange={e => setDescription(e.target.value)}
          placeholder="e.g., Three emails over the first week"
          rows={3}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="workflowEventName">Trigger event{REQUIRED}</Label>
        <EventNameInput id="workflowEventName" value={eventName} onChange={setEventName} />
        <p className="text-xs text-neutral-500">The event that triggers this workflow to start for a contact</p>
      </div>

      <WorkflowEntryRules value={entryRule} onChange={setEntryRule} eventName={eventName} />

      <DialogFooter className="flex-col sm:flex-row gap-2">
        <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting} className="w-full sm:w-auto">
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={isSubmitting || entryRuleError(entryRule) !== null}
          className="w-full sm:w-auto"
        >
          {workflow ? (isSubmitting ? 'Saving…' : 'Save changes') : isSubmitting ? 'Creating…' : 'Create workflow'}
        </Button>
      </DialogFooter>
    </form>
  );
}
