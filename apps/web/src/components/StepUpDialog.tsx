import type {ApiKeySchemas} from '@plunk/shared';
import {ErrorCode, type StepUpResult} from '@plunk/types';
import {Button, cn, Dialog, DialogContent, IconSpinner, Label} from '@plunk/ui';
import {ShieldCheck} from 'lucide-react';
import {useCallback, useEffect, useId, useRef, useState} from 'react';

import {ApiError, network} from '../lib/network';

import {AccountDialogShell, accountDialogClass} from './AccountSection';
import {quietLinkClassName} from './auth/AuthLayout';
import {FieldMessage} from './FieldMessage';
import type {OneTimeCodeMode} from './OneTimeCodeInput';
import {OneTimeCodeInput, oneTimeCodeLength} from './OneTimeCodeInput';

const CANCELLED = 'STEP_UP_CANCELLED';

/** True when the person closed the code prompt: the action didn't fail, so there is nothing to show. */
export function isStepUpCancelled(error: unknown): boolean {
  return error instanceof ApiError && error.code === CANCELLED;
}

/**
 * Runs an action that may need a recent second-factor code (creating, rolling or revoking an API
 * key, widening one). When the API answers STEP_UP_REQUIRED, the code prompt opens on top of the
 * current dialog and the action is retried once the code is accepted. The API then doesn't ask
 * again for five minutes. Render `prompt` next to the dialog that calls `run`.
 */
export function useStepUp() {
  const [open, setOpen] = useState(false);
  const pending = useRef<{resolve: () => void; reject: (error: unknown) => void} | null>(null);

  const ask = () =>
    new Promise<void>((resolve, reject) => {
      pending.current = {resolve, reject};
      setOpen(true);
    });

  const run = useCallback(async <T,>(action: () => Promise<T>): Promise<T> => {
    try {
      return await action();
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== ErrorCode.STEP_UP_REQUIRED) throw error;
      await ask();
      return action();
    }
  }, []);

  const prompt = (
    <StepUpDialog
      open={open}
      onVerified={() => {
        setOpen(false);
        pending.current?.resolve();
        pending.current = null;
      }}
      onCancel={() => {
        setOpen(false);
        pending.current?.reject(new ApiError('Cancelled', CANCELLED));
        pending.current = null;
      }}
    />
  );

  return {run, prompt, prompting: open};
}

function StepUpDialog({open, onVerified, onCancel}: {open: boolean; onVerified: () => void; onCancel: () => void}) {
  const [code, setCode] = useState('');
  const [mode, setMode] = useState<OneTimeCodeMode>('totp');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const codeId = useId();
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setCode('');
      setMode('totp');
      setError(null);
    }
  }, [open]);

  // The field is disabled while a code is checked; refocus it once it can be retyped.
  useEffect(() => {
    if (open && !submitting) codeRef.current?.focus();
  }, [open, submitting, error]);

  const submit = async (value = code) => {
    if (value.length !== oneTimeCodeLength(mode) || submitting) return;

    setSubmitting(true);
    setError(null);
    try {
      await network.fetch<StepUpResult, typeof ApiKeySchemas.stepUp>('POST', '/users/@me/step-up', {code: value});
      onVerified();
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'That code didn’t work. Try the newest one.');
      setCode('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    // Opens inside another dialog, which hides itself meanwhile (see `prompting`). Non-modal, so
    // its overlay doesn't stack on that dialog's: one dialog on screen, on one backdrop.
    <Dialog
      open={open}
      modal={false}
      onOpenChange={next => {
        if (!next && !submitting) onCancel();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className={accountDialogClass}
        // Radix would focus the first button ("Use a recovery code"); the code field is what you type into.
        onOpenAutoFocus={event => {
          event.preventDefault();
          codeRef.current?.focus();
        }}
      >
        <AccountDialogShell
          icon={ShieldCheck}
          title="Confirm it’s you"
          description="Enter the code from your authenticator app. You won’t be asked again for 5 minutes."
          onSubmit={() => void submit()}
          footer={
            <>
              <Button type="button" variant="outline" onClick={onCancel} disabled={submitting}>
                Cancel
              </Button>
              <Button type="submit" disabled={code.length !== oneTimeCodeLength(mode) || submitting}>
                {submitting && <IconSpinner size="sm" className="border-white/30 border-t-white" />}
                {submitting ? 'Checking…' : 'Continue'}
              </Button>
            </>
          }
        >
          <div className="space-y-1.5">
            <div className="flex h-5 items-center justify-between gap-3">
              <Label htmlFor={codeId}>{mode === 'totp' ? 'Code from your app' : 'Recovery code'}</Label>
              <button
                type="button"
                className={cn('text-[13px]', quietLinkClassName)}
                onClick={() => {
                  setMode(mode === 'totp' ? 'recovery' : 'totp');
                  setCode('');
                  setError(null);
                  codeRef.current?.focus();
                }}
              >
                {mode === 'totp' ? 'Use a recovery code' : 'Use your app'}
              </button>
            </div>
            <OneTimeCodeInput
              ref={codeRef}
              id={codeId}
              mode={mode}
              value={code}
              onChange={value => {
                setCode(value);
                setError(null);
              }}
              onComplete={value => void submit(value)}
              disabled={submitting}
              aria-invalid={error !== null}
            />
            <FieldMessage error={error} />
          </div>
        </AccountDialogShell>
      </DialogContent>
    </Dialog>
  );
}
