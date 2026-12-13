import {useState} from 'react';

import {useDebounced} from '../../lib/hooks/useDebounced';

/** What is typed into a list's search field, and the value to request once typing pauses. */
export function useListSearch() {
  const [input, setInput] = useState('');
  const value = useDebounced(input);

  return {input, setInput, value, clear: () => setInput('')};
}
