import {useEffect, useState} from 'react';

/** What is typed, once typing pauses. Emptying a field takes effect at once. */
export function useDebounced(input: string, ms = 300): string {
  const [value, setValue] = useState(input);

  useEffect(() => {
    const timer = setTimeout(() => setValue(input), ms);
    return () => clearTimeout(timer);
  }, [input, ms]);

  return input ? value : '';
}
