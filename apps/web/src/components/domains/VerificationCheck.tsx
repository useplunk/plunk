import type {Domain} from '@plunk/db';
import {buildDnsRecordGroups} from '@plunk/shared';
import type {DomainVerificationStatus} from '@plunk/types';
import {Button, IconSpinner} from '@plunk/ui';
import {Clock, RefreshCw} from 'lucide-react';
import {useEffect, useState} from 'react';

import {useConfig} from '../../lib/hooks/useConfig';
import {useDomainDns} from '../../lib/hooks/useDomains';
import {errorText, network} from '../../lib/network';

const CHECK_COOLDOWN_SECONDS = 10;
const DNS_INTERVAL_MS = 10_000;

interface CheckOutcome {
  tone: 'neutral' | 'error';
  message: string;
}

/** Follows a domain until it is verified: its records in DNS, and SES when the user asks. */
export function useDomainCheck(domain: Domain, refresh: () => Promise<unknown>) {
  // SES's own answer from the last manual check. Its tokens can be newer than the stored ones
  // when SES restarted a failed verification.
  const [live, setLive] = useState<{tokens: string[]; verified: boolean} | null>(null);
  const [checking, setChecking] = useState(false);
  const [outcome, setOutcome] = useState<CheckOutcome | null>(null);
  const [cooldown, setCooldown] = useState(0);
  // So the confirmation shows to whoever was waiting for it, and not on every later visit.
  const [wasPending] = useState(!domain.verified);

  const verified = domain.verified || live?.verified === true;
  const {dns, error: dnsError} = useDomainDns(verified ? undefined : domain.id, {every: DNS_INTERVAL_MS});
  const confirmed = dns?.verified === true;
  useEffect(() => {
    if (confirmed) void refresh();
  }, [confirmed, refresh]);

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
    verified,
    dns,
    dnsFailed: !!dnsError,
    tokens: live?.tokens ?? (Array.isArray(domain.dkimTokens) ? (domain.dkimTokens as string[]) : []),
    justVerified: verified && wasPending,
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

type DomainCheck = ReturnType<typeof useDomainCheck>;

/** How far a pending domain is, in a few words. */
export function PendingStatus({dns}: {dns: DomainCheck['dns']}) {
  return (
    <span className="flex items-center gap-1 text-xs text-amber-700">
      <Clock aria-hidden className="h-3.5 w-3.5" />
      {pendingText(dns)}
    </span>
  );
}

export function pendingText(dns: DomainCheck['dns']): string {
  if (dns?.isReady) return 'Waiting for Amazon';
  const {found, total} = countRecords(dns);
  return total === 0 ? 'Waiting for DNS' : `${found} of ${total} records found`;
}

/** The records that verify the domain, by what DNS says about them. All zero while DNS can't be read. */
export function countRecords(dns: DomainCheck['dns']): {found: number; wrong: number; total: number} {
  const records = dns?.records.filter(({key, status}) => key.startsWith('dkim-') && status !== 'unknown') ?? [];
  const found = records.filter(({status}) => status === 'found').length;
  const missing = records.filter(({status}) => status === 'missing').length;
  return {found, wrong: records.length - found - missing, total: records.length};
}

/** What happens next for a pending domain, under its records. */
export function VerificationProgress({domain, check}: {domain: string; check: DomainCheck}) {
  const {dns, dnsFailed} = check;

  if (dns?.isReady) {
    return (
      <div role="status" className="space-y-0.5 text-sm text-pretty">
        <p className="font-medium text-neutral-900">Your part is done. Amazon is confirming {domain}.</p>
        <p className="text-neutral-600">
          This can take a few minutes, sometimes longer. You can leave this page: we’ll email you once it’s verified.
        </p>
      </div>
    );
  }

  if (dns?.records.some(({status}) => status !== 'unknown')) {
    return (
      <p className="text-sm text-pretty text-neutral-700">
        We check your DNS every 10 seconds while this page is open. You can also leave: we’ll email you once the domain
        is verified.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-pretty text-neutral-700">
        We check every few minutes and email you once it’s verified. DNS changes can take up to 48 hours.
      </p>
      {/* Until the first answer there is nothing to fall back from. */}
      {(dns || dnsFailed) && <ManualCheck check={check} />}
    </div>
  );
}

/** For when our own look at DNS fails, for example on a server that may not query it. */
function ManualCheck({check: {checking, cooldown, outcome, run}}: {check: DomainCheck}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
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
