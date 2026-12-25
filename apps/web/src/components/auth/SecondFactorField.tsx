import type {MfaMethod} from '@plunk/types';
import {cn, Label} from '@plunk/ui';
import {Fingerprint} from 'lucide-react';
import {useEffect, useId, useRef} from 'react';

import {FieldMessage} from '../FieldMessage';

import {quietLinkClassName} from './AuthLayout';
import {OneTimeCodeInput} from './OneTimeCodeInput';
import type {SecondFactor} from './useSecondFactor';

const METHOD_LINKS: Record<MfaMethod, string> = {
  passkey: 'Use passkey',
  totp: 'Use your app',
  recovery: 'Use a recovery code',
};

export const PASSKEY_CANCELLED_HINT = 'Nothing was confirmed. Try again.';

/** Links to the other ways to answer the second step. */
export function SecondFactorLinks({
  factor,
  disabled,
  onSwitch,
  className,
}: {
  factor: SecondFactor;
  disabled?: boolean;
  onSwitch: () => void;
  className?: string;
}) {
  if (factor.alternatives.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 sm:gap-x-4">
      {factor.alternatives.map(method => (
        <button
          key={method}
          type="button"
          disabled={disabled}
          className={cn(quietLinkClassName, 'disabled:pointer-events-none disabled:opacity-60', className)}
          onClick={() => {
            factor.switchTo(method);
            onSwitch();
          }}
        >
          {METHOD_LINKS[method]}
        </button>
      ))}
    </div>
  );
}

/**
 * Asks for the second factor in a dialog: a code, or a passkey, which the browser asks for once the
 * form is submitted.
 */
export function SecondFactorField({
  factor,
  busy,
  error,
  hint,
  onEdit,
  onComplete,
  autoFocus,
}: {
  factor: SecondFactor;
  busy: boolean;
  error: string | null;
  hint?: string;
  onEdit: () => void;
  onComplete: (value: string) => unknown;
  autoFocus?: boolean;
}) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const isPasskey = factor.method === 'passkey';
  // With a passkey there is nothing to type, so the focus goes to the button that asks for it: after
  // switching to it and, when this is the first field, at the start and after a failed attempt.
  const previous = useRef<MfaMethod | null>(autoFocus ? null : factor.method);

  useEffect(() => {
    if (busy) {
      if (autoFocus) previous.current = null;
      return;
    }
    if (factor.method === 'passkey' && previous.current !== 'passkey') {
      const submit = panel.current?.closest('form')?.querySelector<HTMLButtonElement>('button[type="submit"]');
      if (submit && !submit.disabled) submit.focus();
      else panel.current?.focus();
    }
    previous.current = factor.method;
  }, [factor.method, busy, autoFocus]);

  const label = {
    passkey: 'Passkey',
    // Shorter next to two links, so the row fits on a phone
    totp: factor.alternatives.length > 1 ? 'App code' : 'Code from your app',
    recovery: 'Recovery code',
  }[factor.method];

  return (
    <div className="space-y-1.5">
      <div className="flex min-h-5 items-center justify-between gap-3">
        {isPasskey ? (
          <span className="text-sm leading-none font-medium">{label}</span>
        ) : (
          <Label htmlFor={id} className="shrink-0">
            {label}
          </Label>
        )}
        <SecondFactorLinks factor={factor} disabled={busy} onSwitch={onEdit} className="text-[13px]" />
      </div>
      {isPasskey ? (
        // The same grid as the code boxes, so switching between them doesn't move the dialog.
        <div
          ref={panel}
          tabIndex={-1}
          className="grid grid-cols-[repeat(3,minmax(0,1fr))_auto_repeat(3,minmax(0,1fr))] gap-2 outline-none"
        >
          <span aria-hidden className="invisible col-start-1 row-start-1 aspect-square" />
          <span aria-hidden className="col-start-4 row-start-1 w-3" />
          <div className="col-span-full row-start-1 flex items-center gap-3 rounded-lg border border-neutral-200 bg-neutral-50 px-4">
            <Fingerprint aria-hidden className="h-5 w-5 shrink-0 text-neutral-700" strokeWidth={1.75} />
            <p className="text-[13px] leading-snug text-pretty text-neutral-600">
              {busy ? 'Follow the steps in your browser.' : 'Your browser asks for it next.'}
            </p>
          </div>
        </div>
      ) : (
        <OneTimeCodeInput
          {...factor.inputProps}
          id={id}
          onChange={value => {
            factor.inputProps.onChange(value);
            onEdit();
          }}
          onComplete={onComplete}
          aria-invalid={error !== null}
          autoFocus={autoFocus}
        />
      )}
      <FieldMessage error={error} hint={hint} />
    </div>
  );
}
