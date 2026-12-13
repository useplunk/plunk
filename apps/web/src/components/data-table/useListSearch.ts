import {useEffect, useState} from 'react';

/** What is typed into a list's search field, and the value to request once typing pauses. */
export function useListSearch() {
  const [input, setInput] = useState('');
  const [value, setValue] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setValue(input), 350);
    return () => clearTimeout(timer);
  }, [input]);

  const clear = () => {
    setInput('');
    setValue('');
  };

  return {input, setInput, value, clear};
}
