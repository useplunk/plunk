import {useCallback, useState} from 'react';

/**
 * State that belongs to one scope (a search, a filter, a page) and is back to `initial` as soon as
 * the scope changes, in the same render. `initial` must keep its identity between renders.
 */
export function useScopedState<T>(scope: string, initial: T) {
  const [state, setState] = useState({scope, value: initial});
  // Forget the old scope's value now, or returning to that scope would bring it back.
  if (state.scope !== scope) setState({scope, value: initial});

  const setValue = useCallback(
    (updater: T | ((current: T) => T)) =>
      setState(current => {
        const value = current.scope === scope ? current.value : initial;
        return {scope, value: updater instanceof Function ? updater(value) : updater};
      }),
    [scope, initial],
  );

  return [state.scope === scope ? state.value : initial, setValue] as const;
}
