import type {Domain} from '@plunk/db';
import {buildDnsRecordGroups} from '@plunk/shared';
import type {DomainVerificationStatus} from '@plunk/types';
import {Button, cn, IconSpinner} from '@plunk/ui';
import {RefreshCw} from 'lucide-react';
import {useEffect, useState} from 'react';

import {useConfig} from '../../lib/hooks/useConfig';
import {errorText, network} from '../../lib/network';

const CHECK_COOLDOWN_SECONDS = 10;

interface CheckOutcome {
  tone: 'neutral' | 'error';
  message: string;
}

/** Asks SES about a domain when the user wants to know now, and what it said. */
export function useDomainCheck(domain: Domain, refresh: () => Promise<unknown>) {
  // SES's own answer from the last manual check. Its tokens can be newer than the stored ones
  // when SES restarted a failed verification.
  const [live, setLive] = useState<{tokens: string[]; verified: boolean} | null>(null);
  const [checking, setChecking] = useState(false);
  const [outcome, setOutcome] = useState<CheckOutcome | null>(null);
  const [cooldown, setCooldown] = useState(0);
  // Set by a manual check that found the domain verified, so the confirmation lands where it was asked.
  const [justVerified, setJustVerified] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timeout = setTimeout(() => setCooldown(seconds => seconds - 1), 1000);
    return () => clearTimeout(timeout);
  }, [cooldown]);

  const run = async () => {
    if (checking || cooldown > 0) return;
    setChecking(true);
    setCooldown(CHECK_COOLDOWN_SECONDS);
    try {
      const status = await network.fetch<DomainVerificationStatus>('GET', `/domains/${domain.id}/verify`);
      setLive({tokens: status.tokens, verified: status.verified});
      await refresh();
      if (status.verified) {
        setOutcome(null);
        setJustVerified(true);
      } else {
        const checkedAt = new Date().toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'});
        setOutcome({tone: 'neutral', message: `Not verified yet, checked at ${checkedAt}.`});
      }
    } catch (error) {
      setOutcome({
        tone: 'error',
        message: errorText(error, 'Couldn’t check verification. Try again in a moment.'),
      });
    } finally {
      setChecking(false);
    }
  };

  return {
    verified: domain.verified || live?.verified === true,
    tokens: live?.tokens ?? (Array.isArray(domain.dkimTokens) ? (domain.dkimTokens as string[]) : []),
    justVerified,
    checking,
    cooldown,
    outcome,
    run,
  };
}

/** The records a domain needs on this Plunk instance. */
export function useDnsRecords(domain: Domain, dkimTokens: string[]) {
  const {data: config} = useConfig();
  const mailFromSubdomain = config?.aws?.mailFromSubdomain ?? 'plunk';

  return {
    groups: buildDnsRecordGroups({dkimTokens, mailFromSubdomain, sesRegion: config?.aws?.sesRegion}),
    mailFromHost: `${mailFromSubdomain}.${domain.domain}`,
  };
}

export function VerificationCheck({
  check: {checking, cooldown, outcome, run},
  className,
}: {
  check: ReturnType<typeof useDomainCheck>;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-2', className)}>
      <Button variant="outline" size="sm" onClick={run} disabled={checking || cooldown > 0} className="bg-white">
        {/* Fixed-width slot so the label never shifts between icon, spinner and countdown. */}
        <span className="inline-flex w-4 justify-center">
          {checking ? (
            <IconSpinner size="sm" />
          ) : cooldown > 0 ? (
            <span className="text-[11px] tabular-nums">{cooldown}s</span>
          ) : (
            <RefreshCw />
          )}
        </span>
        Check now
      </Button>
      <p role="status" className={`text-xs ${outcome?.tone === 'error' ? 'text-red-600' : 'text-neutral-600'}`}>
        {outcome?.message}
      </p>
    </div>
  );
}
