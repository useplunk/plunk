import {useCallback, useEffect, useState} from 'react';
import {toast} from 'sonner';

const FEEDBACK_MS = 2000;

/** True for a moment after `flag()`, for "Copied" style confirmations. */
export function useTransientFlag(): [boolean, () => void] {
  const [flaggedAt, setFlaggedAt] = useState<number | null>(null);

  useEffect(() => {
    if (flaggedAt === null) return;
    const timeout = setTimeout(() => setFlaggedAt(null), FEEDBACK_MS);
    return () => clearTimeout(timeout);
  }, [flaggedAt]);

  return [flaggedAt !== null, useCallback(() => setFlaggedAt(Date.now()), [])];
}

/** Copies text and confirms it through `copied`. Resolves to whether the copy worked. */
export function useCopy() {
  const [copied, flagCopied] = useTransientFlag();

  const copy = useCallback(
    async (text: string): Promise<boolean> => {
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        toast.error('Couldn’t copy. Select the text and copy it yourself.');
        return false;
      }
      flagCopied();
      return true;
    },
    [flagCopied],
  );

  return {copied, copy};
}
