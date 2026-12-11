import {useEffect, useState} from 'react';
import type {ReactNode} from 'react';
import {useForm} from 'react-hook-form';
import {toast} from 'sonner';
import {zodResolver} from '@hookform/resolvers/zod';
import type {Domain} from '@plunk/db';
import type {DomainAuthentication, DomainAuthenticationResponse} from '@plunk/types';
import {DomainSchemas} from '@plunk/shared';
import {
  Button,
  ConfirmDialog,
  cn,
  Dialog,
  DialogContent,
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  IconSpinner,
  Input,
  Skeleton,
} from '@plunk/ui';
import {
  Check,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  Clock,
  Copy,
  Download,
  Globe,
  Minus,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react';
import {buildDnsRecordGroups, quoteTxt, toZoneFile} from '../lib/dnsRecords';
import type {DnsRecord, DnsRecordGroup} from '../lib/dnsRecords';
import {useConfig} from '../lib/hooks/useConfig';
import {
  useAddDomain,
  useCheckDomainVerification,
  useDomainAuthentication,
  useDomains,
  useRemoveDomain,
} from '../lib/hooks/useDomains';
import {AccountDialogShell, accountDialogClass} from './AccountSection';
import {CopiedSwap} from './CopiedSwap';

const CHECK_COOLDOWN_SECONDS = 10;
const COPIED_FEEDBACK_MS = 2000;

interface DnsField {
  label: string;
  /** The exact string the user pastes into their DNS provider. */
  value: string;
  /** Muted trailing context that is deliberately NOT copied, e.g. the zone a name is relative to. */
  suffix?: string;
}

/**
 * The fields a DNS provider's form asks for, in the order it asks for them. Priority simply
 * exists on MX records and is absent everywhere else, exactly as the provider's own form works.
 */
function recordFields(record: DnsRecord, domain: string): DnsField[] {
  return [
    {label: 'Name', value: record.name, suffix: record.name === '@' ? ` (${domain})` : `.${domain}`},
    ...(record.priority === undefined ? [] : [{label: 'Priority', value: String(record.priority)}]),
    {label: 'Value', value: record.type === 'TXT' ? quoteTxt(record.value) : record.value},
  ];
}

function useTransientFlag(durationMs: number): [boolean, () => void] {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!on) return;
    const timeout = setTimeout(() => setOn(false), durationMs);
    return () => clearTimeout(timeout);
  }, [on, durationMs]);
  return [on, () => setOn(true)];
}

/** The whole value is the click target: a DNS value is long and fiddly to hit with a small icon. */
function CopyField({field}: {field: DnsField}) {
  const [copied, flagCopied] = useTransientFlag(COPIED_FEEDBACK_MS);

  return (
    <div className="contents">
      <dt className="py-1 text-[11px] leading-5 text-neutral-500">{field.label}</dt>
      <dd className="col-span-2 grid grid-cols-subgrid">
        <button
          type="button"
          aria-label={`Copy ${field.label.toLowerCase()}: ${field.value}`}
          onClick={async () => {
            await navigator.clipboard.writeText(field.value);
            flagCopied();
          }}
          className="group col-span-2 -mx-1.5 grid cursor-pointer grid-cols-subgrid items-start rounded-md px-1.5 py-1 text-left transition-colors hover:bg-neutral-900/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900"
        >
          <span className="min-w-0 break-all font-mono text-xs leading-5">
            <span className="text-neutral-900">{field.value}</span>
            {field.suffix && <span className="text-neutral-500">{field.suffix}</span>}
          </span>
          <span
            className={`flex h-5 items-center transition-colors ${
              copied ? 'text-green-600' : 'text-neutral-400 group-hover:text-neutral-900'
            }`}
          >
            <CopiedSwap copied={copied} idle={<Copy className="h-3 w-3" />} done={<Check className="h-3 w-3" />} />
          </span>
        </button>
      </dd>
    </div>
  );
}

/** Type, label, value, copy: subgrids keep every copy icon in a list in one column. */
function RecordList({records, domain}: {records: DnsRecord[]; domain: string}) {
  return (
    <div className="grid grid-cols-[3rem_4rem_minmax(0,max-content)_auto_1fr] gap-x-2 divide-y divide-neutral-200/70">
      {records.map(record => (
        <div key={record.key} className="col-span-full grid grid-cols-subgrid py-2">
          <code className="py-1 text-[11px] font-semibold leading-5 text-neutral-900">{record.type}</code>
          <dl className="col-span-3 grid grid-cols-subgrid">
            {recordFields(record, domain).map(field => (
              <CopyField key={field.label} field={field} />
            ))}
          </dl>
        </div>
      ))}
    </div>
  );
}

function OptionalRecords({title, description, children}: {title: string; description: string; children: ReactNode}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="border-t border-neutral-200">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(value => !value)}
        className="cursor-pointer flex w-full items-center gap-1.5 py-2.5 text-left text-xs font-medium text-neutral-700 transition-colors hover:text-neutral-900"
      >
        <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-neutral-400 transition-transform ${open ? '' : '-rotate-90'}`} />
        {title}
        <span className="ml-auto font-normal text-neutral-500">Optional</span>
      </button>
      {open && (
        <div className="pb-2">
          <p className="max-w-prose text-xs text-neutral-600">{description}</p>
          {children}
        </div>
      )}
    </div>
  );
}

/** A secondary route to the same records, so it stays one quiet line under them. */
function ZoneFileDownload({domain, groups}: {domain: string; groups: DnsRecordGroup[]}) {
  const [downloaded, flagDownloaded] = useTransientFlag(COPIED_FEEDBACK_MS);

  const download = () => {
    const url = URL.createObjectURL(new Blob([toZoneFile(domain, groups)], {type: 'text/plain'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${domain}.zone`;
    link.click();
    URL.revokeObjectURL(url);
    flagDownloaded();
  };

  return (
    <p className="mt-3 border-t border-neutral-200 pt-3 text-xs text-neutral-500">
      Or import them in one go:{' '}
      <button
        type="button"
        onClick={download}
        className="group cursor-pointer inline-flex items-center gap-1 rounded font-medium text-neutral-900 focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:outline-none"
      >
        <CopiedSwap
          copied={downloaded}
          idle={
            <span className="inline-flex items-center gap-1">
              <Download className="h-3 w-3" />
              {/* Underlines don't reach into inline-flex children, so the label carries its own. */}
              <span className="underline decoration-neutral-400 underline-offset-2 group-hover:decoration-neutral-900">
                Download {domain}.zone
              </span>
            </span>
          }
          done={
            <span className="inline-flex items-center gap-1">
              <Check className="h-3 w-3 text-green-600" />
              Downloaded
            </span>
          }
        />
      </button>
    </p>
  );
}

function DnsRecordsPanel({domain, groups, mailFromHost}: {domain: string; groups: DnsRecordGroup[]; mailFromHost: string}) {
  const sending = groups.find(group => group.key === 'sending');
  const mailFrom = groups.find(group => group.key === 'mail-from');
  const inbound = groups.find(group => group.key === 'inbound');

  return (
    <div>
      <p className="text-xs text-neutral-500">
        Click a value to copy it. Names are relative to {domain}; add it back if your provider asks for the full name.
      </p>
      {sending && <RecordList records={sending.records} domain={domain} />}
      {mailFrom && (
        <OptionalRecords
          title="Custom MAIL FROM domain"
          description={`Routes bounces and complaints through ${mailFromHost} and improves deliverability.`}
        >
          <RecordList records={mailFrom.records} domain={domain} />
        </OptionalRecords>
      )}
      {inbound && (
        <OptionalRecords
          title="Inbound email"
          description={`Receive email sent to addresses at ${domain}. Only add this if ${domain} doesn’t already receive mail elsewhere.`}
        >
          <RecordList records={inbound.records} domain={domain} />
        </OptionalRecords>
      )}
      <ZoneFileDownload domain={domain} groups={groups} />
    </div>
  );
}

function Step({number, title, last, children}: {number: number; title: string; last?: boolean; children: ReactNode}) {
  return (
    <li className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-3">
      <div className="flex flex-col items-center">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-neutral-300 bg-white text-xs font-semibold tabular-nums text-neutral-900">
          {number}
        </span>
        {!last && <span aria-hidden className="mt-1.5 w-px flex-1 bg-neutral-200" />}
      </div>
      <div className={last ? '' : 'pb-6'}>
        <h4 className="text-sm font-medium leading-6 text-neutral-900">{title}</h4>
        <div className="mt-2">{children}</div>
      </div>
    </li>
  );
}

type Tone = 'healthy' | 'neutral' | 'warning' | 'critical';

const TILE: Record<Tone, string> = {
  healthy: 'bg-green-50 text-green-600',
  neutral: 'bg-neutral-100 text-neutral-600',
  warning: 'bg-amber-50 text-amber-600',
  critical: 'bg-red-50 text-red-600',
};

type Severity = 'pass' | 'warning' | 'critical' | 'unknown';

interface Check {
  key: 'dkim' | 'mailFrom' | 'dmarc';
  label: string;
  severity: Severity;
}

/** Missing DKIM breaks authentication outright; the return path and DMARC are what inboxes reward. */
function checksFor(auth: DomainAuthentication): Check[] {
  return [
    {key: 'dkim', label: 'DKIM', severity: auth.dkim === 'pass' ? 'pass' : 'critical'},
    {
      key: 'mailFrom',
      label: 'Return path',
      severity: auth.mailFrom === 'pass' ? 'pass' : auth.mailFrom === 'off' ? 'unknown' : 'warning',
    },
    {
      key: 'dmarc',
      label: 'DMARC',
      severity: auth.dmarc.status === 'found' ? 'pass' : auth.dmarc.status === 'missing' ? 'warning' : 'unknown',
    },
  ];
}

const CHECK_ICON: Record<Severity, ReactNode> = {
  pass: <Check className="h-3.5 w-3.5 text-green-600" strokeWidth={2.5} />,
  warning: <TriangleAlert className="h-3.5 w-3.5 text-amber-600" />,
  critical: <X className="h-3.5 w-3.5 text-red-600" strokeWidth={2.5} />,
  unknown: <Minus className="h-3.5 w-3.5 text-neutral-500" />,
};

const SEVERITY_LABEL: Record<Severity, string> = {
  pass: 'set up',
  warning: 'recommended',
  critical: 'missing',
  unknown: 'not checked',
};

function CheckChips({checks}: {checks: Check[]}) {
  return (
    <ul className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {checks.map(check => (
        <li key={check.key} className="flex items-center gap-1 text-xs font-medium text-neutral-700">
          {CHECK_ICON[check.severity]}
          {check.label}
          <span className="sr-only"> ({SEVERITY_LABEL[check.severity]})</span>
        </li>
      ))}
    </ul>
  );
}

const DMARC_STARTER: DnsRecord = {key: 'dmarc', type: 'TXT', name: '_dmarc', value: 'v=DMARC1; p=none'};

function Issue({title, children, records, domain}: {title: string; children: ReactNode; records?: DnsRecord[]; domain: string}) {
  return (
    <li className="py-3 first:pt-0">
      <h4 className="text-sm font-medium text-neutral-900">{title}</h4>
      <p className="mt-0.5 max-w-prose text-sm text-pretty text-neutral-600">{children}</p>
      {records && records.length > 0 && (
        <div className="mt-2">
          <RecordList records={records} domain={domain} />
        </div>
      )}
    </li>
  );
}

function VerifiedDetails({
  domain,
  auth,
  groups,
  mailFromHost,
  justVerified,
}: {
  domain: string;
  auth?: DomainAuthentication;
  groups: DnsRecordGroup[];
  mailFromHost: string;
  justVerified: boolean;
}) {
  const [showRecords, setShowRecords] = useState(false);
  const records = (key: DnsRecordGroup['key']) => groups.find(group => group.key === key)?.records;
  const dmarc = auth?.dmarc;

  const issues: ReactNode[] = [];
  if (auth && auth.dkim !== 'pass') {
    issues.push(
      <Issue key="dkim" title="DKIM records missing" records={records('sending')} domain={domain}>
        Inboxes can&rsquo;t confirm mail from {domain} is really yours, so they may reject it or file it as spam. Add
        these records again at your DNS provider.
      </Issue>,
    );
  }
  if (auth && (auth.mailFrom === 'pending' || auth.mailFrom === 'fail')) {
    issues.push(
      <Issue key="mail-from" title="Return path not set up" records={records('mail-from')} domain={domain}>
        Bounces return through amazonses.com instead of {mailFromHost}, so SPF doesn&rsquo;t match your domain.
        These two records fix that.
      </Issue>,
    );
  }
  if (dmarc?.status === 'missing') {
    issues.push(
      <Issue key="dmarc" title="No DMARC record" records={[DMARC_STARTER]} domain={domain}>
        Gmail and Yahoo require DMARC from bulk senders. This record only reports and changes nothing about
        delivery.
      </Issue>,
    );
  }

  return (
    <div className="space-y-4">
      {justVerified && (
        <p role="status" className="text-sm text-green-700">
          Verified. You can now send from any address at {domain}.
        </p>
      )}

      {issues.length > 0 ? (
        <ul className="divide-y divide-neutral-200">{issues}</ul>
      ) : (
        auth && (
          <p className="max-w-prose text-sm text-pretty text-neutral-600">
            Signed with DKIM
            {auth.mailFrom === 'pass' ? `, bounces return through ${mailFromHost}` : ''}
            {dmarc?.status === 'found'
              ? ` and DMARC is set to ${dmarc.policy ?? 'an unrecognised policy'}${dmarc.inheritedFrom ? `, inherited from ${dmarc.inheritedFrom}` : ''}`
              : ''}
            .
          </p>
        )
      )}

      {records('sending')?.length ? (
        <div>
          <button
            type="button"
            aria-expanded={showRecords}
            onClick={() => setShowRecords(value => !value)}
            className="cursor-pointer flex items-center gap-1 rounded-md text-xs font-medium text-neutral-600 hover:text-neutral-900 focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:outline-none"
          >
            <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', showRecords ? '' : '-rotate-90')} />
            All DNS records
          </button>
          {showRecords && (
            <div className="mt-3">
              <DnsRecordsPanel domain={domain} groups={groups} mailFromHost={mailFromHost} />
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

interface CheckOutcome {
  tone: 'neutral' | 'error';
  message: string;
}

function DomainRow({
  domain,
  auth,
  mailFromSubdomain,
  sesRegion,
  onDelete,
  refresh,
}: {
  domain: Domain;
  auth?: DomainAuthentication;
  mailFromSubdomain: string;
  sesRegion?: string;
  onDelete: () => void;
  refresh: () => Promise<unknown>;
}) {
  const {checkVerification} = useCheckDomainVerification();
  // SES's own answer from the last manual check. Its tokens can be newer than the stored ones
  // when SES restarted a failed verification.
  const [live, setLive] = useState<{tokens: string[]; verified: boolean} | null>(null);
  const [checking, setChecking] = useState(false);
  const [outcome, setOutcome] = useState<CheckOutcome | null>(null);
  const [cooldown, setCooldown] = useState(0);
  // Set by a manual check that found the domain verified, so the confirmation lands on this row.
  const [justVerified, setJustVerified] = useState(false);

  const verified = domain.verified || live?.verified === true;
  const checks = verified && auth ? checksFor(auth) : null;
  const broken = checks?.some(check => check.severity === 'critical') ?? false;
  // Rows that need the customer start open; healthy ones stay out of the way.
  const [open, setOpen] = useState(!verified || broken);
  useEffect(() => {
    if (broken) setOpen(true);
  }, [broken]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timeout = setTimeout(() => setCooldown(seconds => seconds - 1), 1000);
    return () => clearTimeout(timeout);
  }, [cooldown]);

  const tokens = live?.tokens ?? (Array.isArray(domain.dkimTokens) ? (domain.dkimTokens as string[]) : []);
  const groups = buildDnsRecordGroups({dkimTokens: tokens, mailFromSubdomain, sesRegion});
  const mailFromHost = `${mailFromSubdomain}.${domain.domain}`;
  const panelId = `domain-panel-${domain.id}`;

  const check = async () => {
    if (checking || cooldown > 0) return;
    setChecking(true);
    setCooldown(CHECK_COOLDOWN_SECONDS);
    try {
      const status = await checkVerification(domain.id);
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
        message: error instanceof Error ? error.message : 'Couldn’t check verification. Try again in a moment.',
      });
    } finally {
      setChecking(false);
    }
  };

  return (
    <li className="bg-white">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(value => !value)}
        className="cursor-pointer flex w-full flex-col gap-1.5 px-4 py-3 text-left transition-colors hover:bg-neutral-50 focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:outline-none focus-visible:ring-inset sm:flex-row sm:items-center sm:gap-4"
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <ChevronDown
            aria-hidden
            className={cn('h-4 w-4 shrink-0 text-neutral-500 transition-transform', open ? '' : '-rotate-90')}
          />
          <span className="truncate text-sm font-medium text-neutral-900">{domain.domain}</span>
        </span>
        <span className="pl-6 sm:pl-0">
          {!verified ? (
            <span className="flex items-center gap-1 text-xs text-amber-700">
              <Clock className="h-3.5 w-3.5" />
              Waiting for DNS
            </span>
          ) : checks ? (
            <CheckChips checks={checks} />
          ) : (
            <span className="flex items-center gap-1 text-xs text-neutral-600">
              <Check className="h-3.5 w-3.5 text-green-600" strokeWidth={2.5} />
              Verified
            </span>
          )}
        </span>
      </button>

      <div
        id={panelId}
        inert={!open}
        className={cn(
          'grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none',
          open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
        )}
      >
        <div className="overflow-hidden">
          <div className="border-t border-neutral-100 px-4 pt-4 pb-4 sm:pl-10">
            {verified ? (
              <VerifiedDetails
                domain={domain.domain}
                auth={auth}
                groups={groups}
                mailFromHost={mailFromHost}
                justVerified={justVerified}
              />
            ) : (
              <ol>
                <Step number={1} title="Add these records at your DNS provider">
                  {tokens.length > 0 ? (
                    <DnsRecordsPanel domain={domain.domain} groups={groups} mailFromHost={mailFromHost} />
                  ) : (
                    <p className="text-sm text-neutral-600">
                      The records are still being generated. Check back in a minute.
                    </p>
                  )}
                </Step>
                <Step number={2} title="Wait for verification" last>
                  <p className="text-sm text-neutral-700">
                    We check every few minutes, so you can leave this page. DNS changes can take up to 48 hours.
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={check}
                      disabled={checking || cooldown > 0}
                      className="bg-white"
                    >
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
                    <p
                      role="status"
                      className={`text-xs ${outcome?.tone === 'error' ? 'text-red-600' : 'text-neutral-600'}`}
                    >
                      {outcome?.message}
                    </p>
                  </div>
                </Step>
              </ol>
            )}

            <div className="mt-4 border-t border-neutral-200 pt-3">
              <button
                type="button"
                onClick={onDelete}
                className="cursor-pointer flex items-center gap-1.5 rounded-md text-xs font-medium text-neutral-600 hover:text-red-600 focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:outline-none"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete {domain.domain}
              </button>
            </div>
          </div>
        </div>
      </div>
    </li>
  );
}

function verdict(
  domains: Domain[],
  authentication: DomainAuthenticationResponse | undefined,
): {tone: Tone; icon: typeof Globe; title: string; body: string} {
  if (domains.length === 0) {
    return {
      tone: 'neutral',
      icon: Globe,
      title: 'Send from your own domain',
      body: 'Add the domain you send from. Plunk gives you the DNS records to verify it.',
    };
  }

  const pending = domains.filter(domain => !domain.verified);
  const checked = domains
    .filter(domain => domain.verified && authentication?.[domain.id])
    .map(domain => ({domain, checks: checksFor(authentication![domain.id]!)}));
  const broken = checked.filter(({checks}) => checks.some(check => check.severity === 'critical'));
  const improvable = checked.filter(({checks}) => checks.some(check => check.severity === 'warning'));
  const names = (list: Domain[]) =>
    list.length === 1 ? list[0]!.domain : `${list.length} domains`;

  if (broken.length > 0) {
    return {
      tone: 'critical',
      icon: CircleAlert,
      title: `Mail from ${names(broken.map(b => b.domain))} fails authentication`,
      body: `${broken.length === 1 ? 'Its' : 'Their'} DKIM records are gone or changed, so inboxes may reject or spam-folder ${broken.length === 1 ? 'it' : 'them'}. Add them again below.`,
    };
  }
  if (pending.length > 0) {
    return {
      tone: 'warning',
      icon: Clock,
      title: `Waiting for DNS on ${names(pending)}`,
      body: 'Add the records below at your DNS provider. We check every few minutes and email you once it’s verified.',
    };
  }
  if (improvable.length > 0) {
    return {
      tone: 'neutral',
      icon: ShieldCheck,
      title: 'Ready to send, with room to improve',
      body: `${names(improvable.map(i => i.domain))} ${improvable.length === 1 ? 'is' : 'are'} verified. The recommended records below help mail land in the inbox.`,
    };
  }
  return {
    tone: 'healthy',
    icon: CircleCheck,
    title: domains.length === 1 ? `${domains[0]!.domain} is set up` : 'All domains are set up',
    body: 'Signed with DKIM, with your own return path and a DMARC policy. Nothing to do.',
  };
}

interface DomainsSettingsProps {
  projectId: string;
}

export function DomainsSettings({projectId}: DomainsSettingsProps) {
  const {domains, mutate: mutateDomains, isLoading} = useDomains(projectId);
  const anyVerified = domains?.some(domain => domain.verified) ?? false;
  const {authentication} = useDomainAuthentication(projectId, anyVerified);
  const {addDomain} = useAddDomain();
  const {removeDomain} = useRemoveDomain();
  const {data: config} = useConfig();

  const [showAddDialog, setShowAddDialog] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [showRemoveDialog, setShowRemoveDialog] = useState(false);
  const [domainToRemove, setDomainToRemove] = useState<{id: string; name: string} | null>(null);

  const form = useForm<{domain: string}>({
    // One field, so any schema failure means the same thing to the user.
    resolver: zodResolver(DomainSchemas.create.omit({projectId: true}), {
      errorMap: () => ({message: 'Enter a domain, like example.com.'}),
    }),
    defaultValues: {domain: ''},
  });

  const openAddDialog = () => {
    form.reset();
    setAddError(null);
    setShowAddDialog(true);
  };

  const onSubmit = async (values: {domain: string}) => {
    try {
      setAddError(null);
      await addDomain(projectId, values.domain);
      await mutateDomains();
      setShowAddDialog(false);
      toast.success(`${values.domain} added. Add its DNS records to verify it.`);
    } catch (error) {
      setAddError(error instanceof Error ? error.message : 'Couldn’t add the domain. Check the spelling and try again.');
    }
  };

  const handleRemoveDomain = async () => {
    if (!domainToRemove) return;

    try {
      await removeDomain(domainToRemove.id);
      await mutateDomains();
      toast.success(`${domainToRemove.name} deleted`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Couldn’t delete the domain. Try again.');
    }
  };

  // Domains that still need the customer's action come first.
  const sortedDomains = [...(domains ?? [])].sort((a, b) => Number(a.verified) - Number(b.verified));
  const summary = domains ? verdict(sortedDomains, authentication) : null;
  const Icon = summary?.icon ?? Globe;

  return (
    <section className="overflow-hidden rounded-lg border border-neutral-200 bg-white shadow-sm">
      <header className="flex flex-col gap-4 px-6 py-5 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          {summary ? (
            <>
              <span
                aria-hidden
                className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-full', TILE[summary.tone])}
              >
                <Icon className="h-5 w-5" strokeWidth={2} />
              </span>
              <div className="min-w-0">
                <h2 className="text-base font-semibold tracking-tight text-balance text-neutral-900">
                  {summary.title}
                </h2>
                <p className="mt-0.5 max-w-prose text-sm text-pretty text-neutral-500">{summary.body}</p>
              </div>
            </>
          ) : (
            <>
              <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-5 w-48" />
                <Skeleton className="h-4 w-72 max-w-full" />
              </div>
            </>
          )}
        </div>
        <Button onClick={openAddDialog} className="shrink-0 self-start sm:self-center">
          <Plus />
          Add domain
        </Button>
      </header>

      {!isLoading && sortedDomains.length > 0 && (
        <div className="px-6 pb-6">
          <ul className="divide-y divide-neutral-200 overflow-hidden rounded-lg border border-neutral-200">
            {sortedDomains.map(domain => (
              <DomainRow
                key={domain.id}
                domain={domain}
                auth={authentication?.[domain.id]}
                mailFromSubdomain={config?.aws?.mailFromSubdomain ?? 'plunk'}
                sesRegion={config?.aws?.sesRegion}
                refresh={mutateDomains}
                onDelete={() => {
                  setDomainToRemove({id: domain.id, name: domain.domain});
                  setShowRemoveDialog(true);
                }}
              />
            ))}
          </ul>
        </div>
      )}

      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContent showCloseButton={false} className={accountDialogClass}>
          <Form {...form}>
            <AccountDialogShell
              icon={Globe}
              title="Add a domain"
              description="The domain you send from, like example.com. You’ll get the DNS records to add next."
              onSubmit={() => void form.handleSubmit(onSubmit)()}
              footer={
                <>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowAddDialog(false)}
                    disabled={form.formState.isSubmitting}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={form.formState.isSubmitting}>
                    {form.formState.isSubmitting && (
                      <IconSpinner size="sm" className="border-white/30 border-t-white" />
                    )}
                    {form.formState.isSubmitting ? 'Adding…' : 'Add domain'}
                  </Button>
                </>
              }
            >
              <div className="grid gap-3">
                <FormField
                  control={form.control}
                  name="domain"
                  render={({field}) => (
                    <FormItem className="space-y-1.5">
                      <FormLabel>Domain</FormLabel>
                      <FormControl>
                        <Input
                          autoFocus
                          placeholder="example.com"
                          autoComplete="off"
                          spellCheck={false}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {addError && (
                  <p role="alert" className="text-sm text-red-600">
                    {addError}
                  </p>
                )}
              </div>
            </AccountDialogShell>
          </Form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={showRemoveDialog}
        onOpenChange={setShowRemoveDialog}
        onConfirm={handleRemoveDomain}
        title={`Delete ${domainToRemove?.name}?`}
        description="You'll stop being able to send from this address until you add and verify it again."
        confirmText="Delete domain"
        variant="destructive"
      />
    </section>
  );
}
