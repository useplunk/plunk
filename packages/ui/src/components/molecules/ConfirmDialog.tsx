import type {LucideIcon} from 'lucide-react';
import {CircleHelp, Trash2} from 'lucide-react';
import * as React from 'react';

import {Input, Label} from '../atoms';

import {FormDialog, FormDialogBody} from './FormDialog';

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The dialog stays open, and can't be confirmed again, until this is done. */
  onConfirm: () => void | Promise<void>;
  title: string;
  description: React.ReactNode;
  /**
   * Shown under the description: an alert, a list of consequences, a choice between options. It sits
   * inside the dialog's form, so a button here needs type="button" or it confirms the action.
   */
  details?: React.ReactNode;
  /**
   * Require the exact phrase to be typed before confirming, e.g. 'DELETE'. Use it for
   * actions that destroy data irreversibly, not for merely disruptive ones.
   */
  confirmPhrase?: string;
  confirmText?: string;
  loadingText?: string;
  cancelText?: string;
  variant?: 'default' | 'destructive';
  /**
   * Shown in the tile above the title. Defaults to a bin for destructive dialogs, so pass one
   * whenever the action is disruptive but doesn't delete anything (cancel, disconnect, reset).
   */
  icon?: LucideIcon;
  /** Blocks confirming for a reason the dialog explains itself, e.g. a field that's still in use. */
  confirmDisabled?: boolean;
}

export function ConfirmDialog({open, onOpenChange, ...confirmation}: ConfirmDialogProps) {
  const close = () => onOpenChange(false);
  return (
    <FormDialog open={open} onClose={close}>
      <Confirmation {...confirmation} onConfirmed={close} />
    </FormDialog>
  );
}

function Confirmation({
  onConfirm,
  onConfirmed,
  title,
  description,
  details,
  confirmPhrase,
  confirmText = 'Confirm',
  loadingText = 'Working…',
  cancelText,
  variant = 'default',
  icon = variant === 'destructive' ? Trash2 : CircleHelp,
  confirmDisabled = false,
}: Omit<ConfirmDialogProps, 'open' | 'onOpenChange'> & {onConfirmed: () => void}) {
  const [typed, setTyped] = React.useState('');
  const [pending, setPending] = React.useState(false);
  const inputId = React.useId();

  const confirm = async () => {
    setPending(true);
    try {
      await onConfirm();
      onConfirmed();
    } finally {
      setPending(false);
    }
  };

  return (
    <FormDialogBody
      icon={icon}
      variant={variant}
      title={title}
      description={description}
      onSubmit={confirm}
      submitText={confirmText}
      busyText={loadingText}
      cancelText={cancelText}
      canSubmit={!confirmDisabled && (!confirmPhrase || typed.trim() === confirmPhrase)}
      busy={pending}
    >
      {(details || confirmPhrase) && (
        <div className="space-y-5">
          {details}
          {confirmPhrase && (
            <div className="grid gap-2">
              <Label htmlFor={inputId} className="font-normal text-neutral-600">
                Type{' '}
                <span className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-xs font-medium text-neutral-900">
                  {confirmPhrase}
                </span>{' '}
                to confirm
              </Label>
              <Input
                id={inputId}
                value={typed}
                onChange={event => setTyped(event.target.value)}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                disabled={pending}
                className="font-mono"
                autoFocus
              />
            </div>
          )}
        </div>
      )}
    </FormDialogBody>
  );
}
