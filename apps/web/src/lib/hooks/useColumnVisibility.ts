import type {OnChangeFn, VisibilityState} from '@tanstack/react-table';
import {useCallback, useMemo} from 'react';

import {useStoredString} from './useStoredString';

function parseVisibility(stored: string | null | undefined, defaults: VisibilityState): VisibilityState {
  if (!stored) return defaults;
  try {
    return {...defaults, ...(JSON.parse(stored) as VisibilityState)};
  } catch {
    return defaults;
  }
}

/** A table's `columnVisibility`, kept in localStorage. `defaults` must keep its identity between renders. */
export function useColumnVisibility(storageKey: string, defaults: VisibilityState) {
  const [stored, store] = useStoredString(storageKey);
  const columnVisibility = useMemo(() => parseVisibility(stored, defaults), [stored, defaults]);

  const setColumnVisibility: OnChangeFn<VisibilityState> = useCallback(
    updater => store(JSON.stringify(typeof updater === 'function' ? updater(columnVisibility) : updater)),
    [store, columnVisibility],
  );

  return [columnVisibility, setColumnVisibility] as const;
}
