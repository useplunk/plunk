import {useStoredString} from './useStoredString';

/**
 * A small string choice (a view, a dismissed notice) kept in localStorage. Anything stored that
 * `validate` rejects counts as nothing stored, so a stale value can't reach the page.
 */
export function usePersistentState<T extends string>(
  storageKey: string,
  defaultValue: T,
  validate: (value: string) => value is T,
): readonly [T, (next: T) => void] {
  const [stored, store] = useStoredString(storageKey);
  return [stored && validate(stored) ? stored : defaultValue, store];
}
