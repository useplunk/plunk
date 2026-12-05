import {useEffect} from 'react';

/**
 * Shows the browser's leave-page warning (tab close, reload, external navigation) while
 * `enabled`. Next.js client-side route changes are not intercepted. `message` is unused:
 * browsers show their own text.
 */
export function useBeforeUnload(enabled: boolean, message?: string): void {
  useEffect(() => {
    if (!enabled) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      // Cancel the event to show the browser's confirmation dialog
      e.preventDefault();
      // Chrome requires returnValue to be set (modern browsers show their own message)
      e.returnValue = '';
      // Some older browsers use the return value
      return '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [enabled]);
}
