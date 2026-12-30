import type {OnChangeFn, ColumnVisibilityState} from '@tanstack/react-table';
import {useCallback, useMemo} from 'react';

import {useStoredString} from './useStoredString';

function parseVisibility(stored: string | null | undefined, defaults: ColumnVisibilityState): ColumnVisibilityState {
  if (!stored) return defaults;
  try {
    return {...defaults, ...(JSON.parse(stored) as ColumnVisibilityState)};
  } catch {
    return defaults;
  }
}

/** A table's `columnVisibility`, kept in localStorage. `defaults` must keep its identity between renders. */
export function useColumnVisibility(storageKey: string, defaults: ColumnVisibilityState) {
  const [stored, store] = useStoredString(storageKey);
  const columnVisibility = useMemo(() => parseVisibility(stored, defaults), [stored, defaults]);

  const setColumnVisibility: OnChangeFn<ColumnVisibilityState> = useCallback(
    updater => store(JSON.stringify(typeof updater === 'function' ? updater(columnVisibility) : updater)),
    [store, columnVisibility],
  );

  return [columnVisibility, setColumnVisibility] as const;
}
