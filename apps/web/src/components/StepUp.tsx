import type {ApiKeySchemas} from '@plunk/shared';
import {ErrorCode, type MfaMethod, type MfaStatus, type StepUpResult} from '@plunk/types';
import {FormDialog, FormDialogBody} from '@plunk/ui';
import {ShieldCheck} from 'lucide-react';
import {createContext, type ReactNode, use, useCallback, useMemo, useRef, useState} from 'react';

import {ApiError, errorText, network} from '../lib/network';
import {PasskeyCancelled, type PasskeyRequestOptions} from '../lib/passkeys';

import {PASSKEY_CANCELLED_HINT, SecondFactorField} from './auth/SecondFactorField';
import {useSecondFactor} from './auth/useSecondFactor';

const CANCELLED = 'STEP_UP_CANCELLED';

/** True when the person closed the code prompt: the action didn't fail, so there is nothing to show. */
export function isStepUpCancelled(error: unknown): boolean {
  return error instanceof ApiError && error.code === CANCELLED;
}

interface StepUpContextValue {
  /**
   * Runs an action that may need a recent second-factor code (API keys, team changes). When the API
   * answers STEP_UP_REQUIRED it asks for one and runs the action again. The API then doesn't ask
   * again for five minutes.
   */
  confirmIdentity: <T>(action: () => Promise<T>) => Promise<T>;
  /** The prompt is on screen. A dialog it opened from hides itself meanwhile. */
  isPrompting: boolean;
}

const StepUpContext = createContext<StepUpContextValue | undefined>(undefined);

export function StepUpProvider({children}: {children: ReactNode}) {
  const [pending, setPending] = useState<{
    methods: MfaMethod[];
    resolve: () => void;
    reject: (error: unknown) => void;
  } | null>(null);
  const isPrompting = pending !== null;
  // One prompt answers every action waiting on it; a second would orphan the first one's promise.
  const prompt = useRef<Promise<void> | null>(null);

  const confirmIdentity = useCallback(async <T,>(action: () => Promise<T>): Promise<T> => {
    try {
      return await action();
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== ErrorCode.STEP_UP_REQUIRED) throw error;
      prompt.current ??= (async () => {
        // Asked for now, not cached: it decides what the prompt opens with
        const {methods} = await network.fetch<MfaStatus>('GET', '/users/@me/mfa');
        await new Promise<void>((resolve, reject) => setPending({methods, resolve, reject}));
      })().finally(() => {
        prompt.current = null;
      });
      await prompt.current;
      return action();
    }
  }, []);

  return (
    <StepUpContext value={useMemo(() => ({confirmIdentity, isPrompting}), [confirmIdentity, isPrompting])}>
      {children}
      <FormDialog
        open={isPrompting}
        modal={false}
        onClose={() => {
          pending?.reject(new ApiError('Cancelled', CANCELLED));
          setPending(null);
        }}
      >
        <StepUpForm
          methods={pending?.methods ?? []}
          onVerified={() => {
            pending?.resolve();
            setPending(null);
          }}
        />
      </FormDialog>
    </StepUpContext>
  );
}

export function useStepUp(): StepUpContextValue {
  const context = use(StepUpContext);
  if (!context) throw new Error('useStepUp must be used within a StepUpProvider');
  return context;
}

function StepUpForm({methods, onVerified}: {methods: MfaMethod[]; onVerified: () => void}) {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cancelled, setCancelled] = useState(false);
  const factor = useSecondFactor(isBusy, methods);
  const isPasskey = factor.method === 'passkey';

  const clearMessages = () => {
    setError(null);
    setCancelled(false);
  };

  const submit = async (typed?: string) => {
    setIsBusy(true);
    clearMessages();
    try {
      const answer = await factor.answer(
        () => network.fetch<PasskeyRequestOptions>('POST', '/users/@me/step-up/passkey'),
        typed,
      );
      await network.fetch<StepUpResult, typeof ApiKeySchemas.stepUp>('POST', '/users/@me/step-up', answer);
      onVerified();
    } catch (error) {
      if (error instanceof PasskeyCancelled) setCancelled(true);
      else setError(errorText(error, 'That didn’t work. Try again.'));
      factor.clear();
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <FormDialogBody
      icon={ShieldCheck}
      title="Confirm it’s you"
      description={`${isPasskey ? 'Use your passkey' : factor.method === 'totp' ? 'Enter the code from your authenticator app' : 'Enter one of your recovery codes'}. You won’t be asked again for 5 minutes.`}
      onSubmit={() => submit()}
      submitText={isPasskey ? 'Use passkey' : 'Continue'}
      busyText={isPasskey ? 'Waiting…' : 'Checking…'}
      canSubmit={factor.isComplete}
      busy={isBusy}
    >
      <SecondFactorField
        factor={factor}
        busy={isBusy}
        error={error}
        hint={cancelled ? PASSKEY_CANCELLED_HINT : undefined}
        onEdit={clearMessages}
        onComplete={submit}
        autoFocus
      />
    </FormDialogBody>
  );
}
