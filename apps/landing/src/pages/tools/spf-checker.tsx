import {
  FAQSection,
  FeatureCTA,
  MoreTools,
  Page,
  ToolExplainer,
  ToolFindings,
  ToolHero,
  ToolPanel,
  ToolPill,
  ToolRecord,
  ToolResult,
  ToolResults,
  ToolVerdict,
  useLookup,
  worstTone,
} from '../../components';
import type {FAQ, ToolIssue, ToolTone} from '../../components';
import React, {useState} from 'react';
import {Button, Input} from '@plunk/ui';
import {cleanDomain, queryDns} from '../../lib/dns';

interface SpfMechanism {
  qualifier: string;
  type: string;
  value: string;
}

interface ParsedSpf {
  mechanisms: SpfMechanism[];
  allMechanism: string | null;
  /** The domain whose SPF record applies when no "all" matches (the redirect= modifier). */
  redirect: string | null;
  issues: ToolIssue[];
  grade: ToolTone;
}

// RFC 7208 §4.6.4: these mechanisms and the redirect modifier each cost a DNS lookup; more than 10 is a PermError.
const DNS_LOOKUP_MECHS = new Set(['include', 'a', 'mx', 'ptr', 'exists']);
const LOOKUP_LIMIT = 10;

function parseSpfRecord(record: string): ParsedSpf {
  const parts = record.split(/\s+/);
  const mechanisms: SpfMechanism[] = [];
  let allMechanism: string | null = null;
  let redirect: string | null = null;
  const issues: ToolIssue[] = [];
  let lookupCount = 0;

  for (const part of parts.slice(1)) {
    const lower = part.toLowerCase();
    // Modifiers are name=value (RFC 7208 §6). Only redirect affects the result; exp= only words the rejection.
    const modifier = /^([a-z][a-z0-9_.-]*)=(.*)$/i.exec(part);
    if (modifier) {
      if (modifier[1]!.toLowerCase() === 'redirect') redirect = modifier[2]!;
      continue;
    }
    if (lower === '+all' || lower === '-all' || lower === '~all' || lower === '?all' || lower === 'all') {
      allMechanism = lower === 'all' ? '+all' : lower;
      continue;
    }

    let qualifier = '+';
    let mech = part;
    const firstChar = part[0] ?? '';
    if (['+', '-', '~', '?'].includes(firstChar)) {
      qualifier = firstChar;
      mech = part.slice(1);
    }

    const colonIdx = mech.indexOf(':');
    const slashIdx = mech.indexOf('/');
    const endIdx = colonIdx > -1 ? colonIdx : slashIdx > -1 ? slashIdx : mech.length;
    const type = mech.slice(0, endIdx).toLowerCase();
    const value = colonIdx > -1 ? mech.slice(colonIdx + 1) : '';

    if (DNS_LOOKUP_MECHS.has(type)) lookupCount++;

    mechanisms.push({qualifier, type, value});
  }

  // redirect is ignored when the record has an "all" (RFC 7208 §6.1).
  if (redirect && !allMechanism) {
    lookupCount++;
    issues.push({
      tone: 'ok',
      label: `Policy comes from ${redirect}`,
      detail: `redirect=${redirect} hands every sender not listed here to that domain’s SPF record, including its "all".`,
    });
  } else if (!allMechanism) {
    issues.push({
      tone: 'warn',
      label: 'No "all" mechanism',
      detail: 'SPF records should end with -all, ~all, or ?all to define default behaviour for unlisted senders.',
    });
  } else if (allMechanism === '+all') {
    issues.push({
      tone: 'err',
      label: '+all allows any server to send',
      detail:
        '+all means any mail server in the world can send email claiming to be from your domain, completely defeating SPF protection.',
    });
  } else if (allMechanism === '?all') {
    issues.push({
      tone: 'warn',
      label: '?all is too permissive',
      detail: '?all (neutral) gives no protection. Consider upgrading to ~all (softfail) or -all (hard fail).',
    });
  } else if (allMechanism === '~all') {
    issues.push({
      tone: 'warn',
      label: '~all softfail is acceptable but not optimal',
      detail:
        'Softfail marks unauthorised senders as suspicious but still delivers them. Prefer -all for maximum protection once your legitimate senders are configured.',
    });
  } else if (allMechanism === '-all') {
    issues.push({
      tone: 'ok',
      label: '-all hard fail is the strongest policy',
      detail: 'Mail servers are instructed to reject email from any server not listed in your SPF record.',
    });
  }

  if (lookupCount > LOOKUP_LIMIT) {
    issues.push({
      tone: 'err',
      label: `DNS lookup limit exceeded (${lookupCount}/10)`,
      detail: `SPF is limited to 10 DNS lookups. Exceeding this causes a PermError, making SPF fail permanently. Consolidate includes or use IP ranges.`,
    });
  } else if (lookupCount >= LOOKUP_LIMIT - 3) {
    issues.push({
      tone: 'warn',
      label: `Approaching DNS lookup limit (${lookupCount}/10)`,
      detail: 'Adding more senders could push you over the 10 lookup limit. Monitor and consolidate where possible.',
    });
  } else {
    issues.push({
      tone: 'ok',
      label: `DNS lookups within limit (${lookupCount}/10)`,
      detail: 'Your SPF record uses an acceptable number of DNS lookups.',
    });
  }

  const ptrMechs = mechanisms.filter(m => m.type === 'ptr');
  if (ptrMechs.length > 0) {
    issues.push({
      tone: 'warn',
      label: 'ptr mechanism is deprecated',
      detail:
        'The ptr mechanism is slow and unreliable. RFC 7208 recommends avoiding it. Use ip4/ip6 or include instead.',
    });
  }

  const grade = worstTone(issues);

  return {mechanisms, allMechanism, redirect, issues, grade};
}

function qualifierLabel(q: string): {label: string; tone: ToolTone | 'neutral'} {
  if (q === '+') return {label: 'Pass', tone: 'ok'};
  if (q === '-') return {label: 'Fail', tone: 'err'};
  if (q === '~') return {label: 'Softfail', tone: 'warn'};
  return {label: 'Neutral', tone: 'neutral'};
}

const VERDICTS: Record<ToolTone, string> = {
  ok: 'SPF is set up correctly',
  warn: 'SPF needs attention',
  err: 'SPF has critical errors',
};

const explainer = [
  {
    title: 'Authorise senders',
    body: 'SPF lets you publish a list of mail servers allowed to send on your behalf. Any server not on the list fails SPF validation.',
  },
  {
    title: 'Prevent spoofing',
    body: 'Without SPF, anyone can claim to send email from your domain. SPF makes it possible for receiving servers to detect and reject spoofed messages.',
  },
  {
    title: '10 lookup limit',
    body: 'SPF allows at most 10 DNS lookups per evaluation. Exceeding this causes a PermError, making SPF permanently fail. Monitor your lookup count carefully.',
  },
  {
    title: 'SPF is not enough alone',
    body: 'SPF validates the envelope sender, not the visible From header. You need DMARC to tie SPF (and DKIM) results to the From header and actually block spoofed email.',
  },
  {
    title: 'One record only',
    body: 'A domain must have exactly one SPF TXT record. Multiple v=spf1 records cause a PermError. Merge all sending sources into a single record.',
  },
  {
    title: 'Hard fail vs softfail',
    body: '-all (hard fail) instructs servers to reject non-matching mail. ~all (softfail) marks it as suspicious. Use -all in production once all senders are listed.',
  },
];

const faqs: FAQ[] = [
  {
    question: 'What is an SPF record?',
    answer:
      'An SPF (Sender Policy Framework) record is a DNS TXT record that lists the mail servers authorised to send email on behalf of your domain. Receiving mail servers check this record to verify that incoming email claiming to be from your domain was sent by an authorised server. Without SPF, anyone can spoof your domain in the From address.',
  },
  {
    question: 'What does -all vs ~all mean?',
    answer:
      '-all (hard fail) instructs receiving servers to reject any email not matching your SPF record. ~all (softfail) marks non-matching emails as suspicious but still delivers them. For production domains, -all is recommended once all your legitimate sending sources are added.',
  },
  {
    question: 'Why is there a 10 DNS lookup limit?',
    answer:
      'RFC 7208 limits SPF to 10 DNS lookups to prevent denial-of-service attacks and excessive DNS load. Each include, a, mx, ptr, and exists mechanism counts as one lookup. Exceeding 10 lookups causes a PermError, which effectively makes SPF fail for your domain.',
  },
  {
    question: 'Can I have multiple SPF records?',
    answer:
      'No. Having more than one SPF (v=spf1) TXT record on your domain causes a PermError and breaks SPF authentication. If you need to authorise multiple senders, combine everything into a single SPF record using multiple mechanisms.',
  },
  {
    question: 'Does SPF alone protect against spoofing?',
    answer:
      'SPF alone is not enough. SPF only validates the envelope sender (the "Return-Path" address), not the visible "From" header. DMARC is required to connect SPF (and DKIM) validation to the From header and actually prevent spoofing of your visible sender address.',
  },
];

interface SpfLookupResult {
  domain: string;
  found: boolean;
  multiple: boolean;
  records: string[];
  error?: string;
}

async function lookupSpf(input: string): Promise<SpfLookupResult> {
  const domain = cleanDomain(input);
  try {
    const records = (await queryDns(domain, 'TXT')).filter(r => r.startsWith('v=spf1'));
    return {domain, found: records.length > 0, multiple: records.length > 1, records};
  } catch {
    return {domain, found: false, multiple: false, records: [], error: 'DNS lookup failed'};
  }
}

export default function SpfCheckerPage() {
  const [domain, setDomain] = useState('');
  const {loading, result, submit} = useLookup(() => lookupSpf(domain));
  const parsed = result?.found && result.records[0] ? parseSpfRecord(result.records[0]) : null;

  return (
    <Page
      path={'/tools/spf-checker'}
      title={'SPF Record Checker | Free SPF Lookup & Validator | Plunk'}
      description={
        'Free SPF record checker. Look up and validate your domain\'s SPF record, check for misconfigurations, and get actionable advice to improve email deliverability.'
      }
      og={{
        description:
          'Free SPF record checker. Look up and validate your domain SPF record and get actionable deliverability advice.',
      }}
      image={{title: 'Free SPF Record Checker', tag: 'Tool', alt: 'Plunk SPF Checker'}}
    >
      <ToolHero
        title={'SPF record checker'}
        subtitle={
          'Look up any domain’s SPF record, see who is allowed to send for it, and catch the mistakes that hurt deliverability.'
        }
      >
        <ToolPanel>
          <form onSubmit={submit} className={'flex flex-col gap-3 sm:flex-row'}>
            <label htmlFor="domain" className={'sr-only'}>
              Domain name
            </label>
            <Input
              id="domain"
              type="text"
              value={domain}
              onChange={e => setDomain(e.target.value)}
              placeholder="example.com"
              required
              className={'h-11 flex-1'}
            />
            <Button type="submit" className={'h-11 px-6'} disabled={loading}>
              {loading ? 'Checking…' : 'Check SPF'}
            </Button>
          </form>
        </ToolPanel>

        {result && (
          <ToolResults>
            {!result.found ? (
              <>
                <ToolVerdict
                  tone={'err'}
                  title={result.error ? 'The lookup failed' : 'No SPF record found'}
                  detail={
                    result.error
                      ? 'Check the domain and try again.'
                      : `Without SPF, anyone can send email that claims to be from ${result.domain}, and your real email is more likely to land in spam.`
                  }
                />
                {!result.error && (
                  <ToolResult title={`Add a TXT record to ${result.domain}`}>
                    <ToolRecord>v=spf1 include:your-email-provider.com -all</ToolRecord>
                  </ToolResult>
                )}
              </>
            ) : (
              <>
                {parsed && (
                  <ToolVerdict
                    tone={parsed.grade}
                    title={VERDICTS[parsed.grade]}
                    detail={result.domain}
                  />
                )}

                {result.multiple && (
                  <ToolVerdict
                    tone={'err'}
                    title={'More than one SPF record'}
                    detail={
                      'Two SPF records cause a PermError and break SPF entirely. Merge them into a single v=spf1 record.'
                    }
                  />
                )}

                <ToolResult title={'Record'}>
                  <ToolRecord>{result.records[0]}</ToolRecord>
                </ToolResult>

                {parsed && (
                  <>
                    <ToolResult title={'Who can send'}>
                      <ul className={'divide-y divide-neutral-100'}>
                        {parsed.mechanisms.map((m, i) => {
                          const {label, tone} = qualifierLabel(m.qualifier);
                          return (
                            <li key={i} className={'flex items-center gap-3 py-3 first:pt-0'}>
                              <ToolPill tone={tone}>{label}</ToolPill>
                              <span className={'font-code text-ui font-medium text-neutral-900'}>{m.type}</span>
                              {m.value && (
                                <span className={'truncate font-code text-ui text-neutral-500'}>{m.value}</span>
                              )}
                            </li>
                          );
                        })}
                        {parsed.allMechanism && (
                          <li className={'flex items-center gap-3 py-3 last:pb-0'}>
                            <ToolPill tone={qualifierLabel(parsed.allMechanism[0] ?? '+').tone}>
                              {qualifierLabel(parsed.allMechanism[0] ?? '+').label}
                            </ToolPill>
                            <span className={'font-code text-ui font-medium text-neutral-900'}>all</span>
                            <span className={'text-ui text-neutral-500'}>Everyone else</span>
                          </li>
                        )}
                        {parsed.redirect && !parsed.allMechanism && (
                          <li className={'flex items-center gap-3 py-3 last:pb-0'}>
                            <ToolPill tone={'neutral'}>Redirect</ToolPill>
                            <span className={'truncate font-code text-ui font-medium text-neutral-900'}>
                              {parsed.redirect}
                            </span>
                            <span className={'text-ui text-neutral-500'}>Everyone else</span>
                          </li>
                        )}
                      </ul>
                    </ToolResult>

                    <ToolFindings issues={parsed.issues} />
                  </>
                )}
              </>
            )}
          </ToolResults>
        )}
      </ToolHero>

      <ToolExplainer
        title={'How SPF protects your domain'}
        subtitle={'SPF is the first line of defence against email spoofing and phishing.'}
        items={explainer}
      />

      <MoreTools current={'spf-checker'} />

      <FAQSection faqs={faqs} schemaId="faq-spf-checker" />

      <FeatureCTA
        title={'SPF, DKIM and DMARC, handled.'}
        body={'Plunk walks you through domain authentication and keeps an eye on your sending reputation.'}
        secondary={{href: '/guides/what-is-spf', label: 'What is SPF?'}}
      />
    </Page>
  );
}
