import {useEffect, useRef, useState} from 'react';

/** Copies text to the clipboard and reports `copied` for `resetMs`, so the button can say so. */
export function useCopy(resetMs = 2000) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = (text: string) => {
    // The clipboard is missing outside secure contexts and can refuse; then nothing is copied and nothing claims it was.
    navigator.clipboard?.writeText(text).then(
      () => {
        setCopied(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopied(false), resetMs);
      },
      () => {},
    );
  };

  return {copied, copy};
}
