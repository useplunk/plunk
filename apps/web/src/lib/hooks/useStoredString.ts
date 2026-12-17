import {useCallback, useSyncExternalStore} from 'react';

/** `storage` events only reach other tabs, so writes announce themselves to this one. */
const CHANGE_EVENT = 'plunk:storage-changed';

function subscribe(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(CHANGE_EVENT, callback);
  };
}

/**
 * A localStorage entry as React state, shared by every component that reads the same key.
 *
 * `undefined` means not known yet: during the server render and hydration, or while there is no
 * key. `null` means nothing is stored. Setting `null` removes the entry.
 */
export function useStoredString(key: string | undefined) {
  const value = useSyncExternalStore(
    subscribe,
    () => (key ? localStorage.getItem(key) : undefined),
    () => undefined,
  );

  const setValue = useCallback(
    (next: string | null) => {
      if (!key) return;
      if (next === null) {
        localStorage.removeItem(key);
      } else {
        localStorage.setItem(key, next);
      }
      window.dispatchEvent(new Event(CHANGE_EVENT));
    },
    [key],
  );

  return [value, setValue] as const;
}
