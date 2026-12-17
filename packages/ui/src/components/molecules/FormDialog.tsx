import type {LucideIcon} from 'lucide-react';
import * as React from 'react';

import {cn} from '../../lib';
import {Button, IconSpinner} from '../atoms';
import {Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle} from '../atoms/Dialog';

interface FormDialogContextValue {
  close: () => void;
  setLocked: (locked: boolean) => void;
}

const FormDialogContext = React.createContext<FormDialogContextValue | null>(null);

/**
 * A dialog that does one thing: fill in, confirm, done. Its child is a component that renders a
 * FormDialogBody. That component mounts when the dialog opens and unmounts once it has closed, so
 * it can keep the form in its own state and every opening starts fresh. While the dialog animates
 * out it keeps showing what it last showed, so the child may be null once there is nothing open.
 */
export function FormDialog({
  open,
  onClose,
  hidden = false,
  modal = true,
  className,
  children,
}: {
  open: boolean;
  onClose: () => void;
  /** Out of sight but still mounted, while another dialog takes over for a moment. */
  hidden?: boolean;
  /** False for a dialog that opens over another: it shares that one's backdrop. */
  modal?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const [shown, setShown] = React.useState(children);
  if (open && shown !== children) setShown(children);

  const locked = React.useRef(false);
  const close = () => {
    if (!locked.current) onClose();
  };

  return (
    <Dialog open={open} modal={modal} onOpenChange={next => !next && close()}>
      <DialogContent
        showCloseButton={false}
        className={cn(
          'w-[calc(100%-2rem)] gap-0 overflow-hidden rounded-xl p-0 shadow-xl outline-none sm:max-w-md sm:rounded-xl',
          hidden && 'invisible',
          className,
        )}
      >
        <FormDialogContext
          value={{
            close,
            setLocked: value => {
              locked.current = value;
            },
          }}
        >
          {open ? children : shown}
        </FormDialogContext>
      </DialogContent>
    </Dialog>
  );
}

const TILE = {
  default: 'bg-neutral-100 text-neutral-700',
  destructive: 'bg-red-50 text-red-600',
};

interface FormDialogBodyProps {
  /** Shown in the tile above the title. */
  icon: LucideIcon;
  variant?: 'default' | 'destructive';
  /** "Step 1 of 2", so it's clear another screen follows. */
  step?: string;
  title: string;
  description: React.ReactNode;
  children?: React.ReactNode;
  onSubmit: () => unknown;
  submitText: string;
  /** Replaces `submitText` while `busy`. */
  busyText?: string;
  cancelText?: string;
  canSubmit?: boolean;
  /** A request is running. The dialog can't be closed then, because that would hide its outcome. */
  busy?: boolean;
  /** Shows something that is gone once the dialog closes, so only the submit button closes it. */
  mustAcknowledge?: boolean;
}

/** The frame of every form dialog: icon, title, the form, and a footer with its two buttons. */
export function FormDialogBody({
  icon: Icon,
  variant = 'default',
  step,
  title,
  description,
  children,
  onSubmit,
  submitText,
  busyText = submitText,
  cancelText = 'Cancel',
  canSubmit = true,
  busy = false,
  mustAcknowledge = false,
}: FormDialogBodyProps) {
  const dialog = React.use(FormDialogContext);
  if (!dialog) throw new Error('FormDialogBody must be used within a FormDialog');

  React.useEffect(() => {
    dialog.setLocked(busy || mustAcknowledge);
  });

  return (
    <form
      noValidate
      onSubmit={event => {
        event.preventDefault();
        // React passes the event on to the form that the dialog was opened from.
        event.stopPropagation();
        if (canSubmit && !busy) void onSubmit();
      }}
    >
      {/* On phones the footer stacks its buttons, so the body leaves room for both of them. */}
      <div className="max-h-[calc(90dvh-9rem)] overflow-y-auto p-6 sm:max-h-[calc(90vh-4rem)]">
        <div className="mb-4 flex items-center justify-between">
          <div className={cn('flex h-10 w-10 items-center justify-center rounded-lg', TILE[variant])}>
            <Icon className="h-5 w-5" strokeWidth={1.75} />
          </div>
          {step && <span className="text-xs font-medium text-neutral-500 tabular-nums">{step}</span>}
        </div>
        <DialogHeader className="space-y-1.5 text-left">
          <DialogTitle className="text-base leading-6 font-semibold tracking-normal text-neutral-900">
            {title}
          </DialogTitle>
          {/* A div, not the default <p>, so callers can pass paragraphs and lists. */}
          <DialogDescription asChild>
            <div className="text-sm leading-relaxed text-neutral-500 [&_strong]:font-medium [&_strong]:text-neutral-900">
              {description}
            </div>
          </DialogDescription>
        </DialogHeader>
        {children && <div className="mt-6">{children}</div>}
      </div>

      <DialogFooter className="gap-2 border-t border-neutral-100 bg-neutral-50 px-6 py-3">
        {!mustAcknowledge && (
          <Button type="button" variant="outline" onClick={dialog.close} disabled={busy}>
            {cancelText}
          </Button>
        )}
        <Button type="submit" variant={variant} disabled={!canSubmit || busy}>
          {busy && <IconSpinner size="sm" />}
          {busy ? busyText : submitText}
        </Button>
      </DialogFooter>
    </form>
  );
}
