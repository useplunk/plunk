import {useEffect, useRef, useState} from 'react';

import {type OneTimeCodeMode, oneTimeCodeLength} from './OneTimeCodeInput';

/**
 * A second-factor code being typed, from the authenticator app or a recovery code. `busy` is
 * whether it is being checked: the field is disabled then, so it gets the focus back afterwards and
 * a wrong code can be retyped straight away.
 */
export function useOneTimeCode(busy: boolean) {
  const ref = useRef<HTMLInputElement>(null);
  const wasBusy = useRef(false);
  const [mode, setMode] = useState<OneTimeCodeMode>('totp');
  const [code, setCode] = useState('');

  useEffect(() => {
    if (wasBusy.current && !busy) ref.current?.focus();
    wasBusy.current = busy;
  }, [busy]);

  return {
    mode,
    code,
    isComplete: code.length === oneTimeCodeLength(mode),
    clear: () => setCode(''),
    switchMode: () => {
      setMode(mode === 'totp' ? 'recovery' : 'totp');
      setCode('');
      ref.current?.focus();
    },
    inputProps: {ref, mode, value: code, onChange: setCode, disabled: busy},
  };
}
