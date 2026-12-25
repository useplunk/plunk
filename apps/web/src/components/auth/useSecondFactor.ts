import type {MfaMethod} from '@plunk/types';
import {useState} from 'react';

import {useRefocus} from '../../lib/hooks/useRefocus';
import {askForPasskey, type PasskeyRequestOptions, supportsPasskeys} from '../../lib/passkeys';

import {oneTimeCodeLength} from './OneTimeCodeInput';

/**
 * The answer to a second step: a passkey, or a code being typed from the authenticator app or the
 * recovery codes. `methods` is what the account has, the preferred one first. `busy` is whether an
 * answer is being checked.
 */
export function useSecondFactor(busy: boolean, methods: readonly MfaMethod[]) {
  const usable = methods.filter(method => method !== 'passkey' || supportsPasskeys());
  const ref = useRefocus<HTMLInputElement>(busy);
  const [method, setMethod] = useState<MfaMethod>(usable[0] ?? 'recovery');
  const [code, setCode] = useState('');

  return {
    method,
    /** The other ways to answer, to offer as links. */
    alternatives: usable.filter(other => other !== method),
    code,
    isComplete: method === 'passkey' || code.length === oneTimeCodeLength(method),
    clear: () => setCode(''),
    switchTo: (next: MfaMethod) => {
      setMethod(next);
      setCode('');
      ref.current?.focus();
    },
    /**
     * What to send to the API. For a passkey this opens the browser's prompt, and throws
     * PasskeyCancelled when it is closed.
     */
    answer: async (passkeyOptions: () => Promise<PasskeyRequestOptions>, typed = code) =>
      method === 'passkey' ? {passkey: await askForPasskey(await passkeyOptions())} : {code: typed},
    inputProps: {
      ref,
      mode: method === 'recovery' ? ('recovery' as const) : ('totp' as const),
      value: code,
      onChange: setCode,
      disabled: busy,
    },
  };
}

export type SecondFactor = ReturnType<typeof useSecondFactor>;
