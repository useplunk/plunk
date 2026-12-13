import {Button} from '@plunk/ui';
import {type ComponentProps, useEffect, useState} from 'react';
import {toast} from 'sonner';

import {useStoredString} from '../../lib/hooks/useStoredString';
import {errorText, network} from '../../lib/network';

const COOLDOWN_MS = 60_000;

/** Sends the verification email again, at most once a minute in this browser. */
export function ResendVerificationButton(props: Pick<ComponentProps<typeof Button>, 'variant' | 'size' | 'className'>) {
  const [stored, setStored] = useStoredString('plunk:email-verification-cooldown');
  const [now, setNow] = useState(() => Date.now());
  const [isSending, setIsSending] = useState(false);

  // More than one cooldown away means the clock was changed since.
  const remaining = Number(stored ?? 0) - now;
  const isCoolingDown = remaining > 0 && remaining <= COOLDOWN_MS;

  useEffect(() => {
    if (!isCoolingDown) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [isCoolingDown]);

  const resend = async () => {
    setIsSending(true);
    try {
      await network.fetch('POST', '/auth/request-verification');
      toast.success('Verification email sent. Check your inbox.');
    } catch (error) {
      toast.error(errorText(error, 'Couldn’t send the verification email. Try again in a moment.'));
    } finally {
      const sentAt = Date.now();
      setNow(sentAt);
      setStored(String(sentAt + COOLDOWN_MS));
      setIsSending(false);
    }
  };

  return (
    <Button {...props} onClick={() => void resend()} disabled={isSending || isCoolingDown}>
      {isSending ? 'Sending…' : isCoolingDown ? `Resend in ${Math.ceil(remaining / 1000)}s` : 'Resend email'}
    </Button>
  );
}
