import {useEffect, useRef} from 'react';

/**
 * A ref for a field that is disabled while `busy`. Disabling it drops the focus, so it gets it back
 * afterwards and a failed attempt can be corrected or sent again straight from the keyboard.
 */
export function useRefocus<T extends HTMLElement>(busy: boolean) {
  const ref = useRef<T>(null);
  const wasBusy = useRef(false);

  useEffect(() => {
    if (wasBusy.current && !busy) ref.current?.focus();
    wasBusy.current = busy;
  }, [busy]);

  return ref;
}
