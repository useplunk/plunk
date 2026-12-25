import {useState} from 'react';

import {errorText} from '../lib/network';
import {PasskeyCancelled} from '../lib/passkeys';

import {isStepUpCancelled, useStepUp} from './StepUp';

/**
 * A form's request: whether it is running, and what went wrong last time. When the API wants a
 * recent second-factor code first, the code prompt opens and the request is then sent again.
 */
export function useRequest() {
  const {confirmIdentity} = useStepUp();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [passkeyCancelled, setPasskeyCancelled] = useState(false);

  const clearMessages = () => {
    setError(null);
    setPasskeyCancelled(false);
  };

  /** False when the request failed, or the code prompt or the browser's passkey prompt was closed. */
  const send = async (request: () => Promise<unknown>, failedText: string): Promise<boolean> => {
    setIsBusy(true);
    clearMessages();
    try {
      await confirmIdentity(request);
      return true;
    } catch (error) {
      if (error instanceof PasskeyCancelled) setPasskeyCancelled(true);
      else if (!isStepUpCancelled(error)) setError(errorText(error, failedText));
      return false;
    } finally {
      setIsBusy(false);
    }
  };

  return {send, isBusy, error, passkeyCancelled, clearError: clearMessages};
}
