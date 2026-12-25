import type {Domain} from '@plunk/db';
import type {DnsRecord, DnsRecordGroup} from '@plunk/shared';
import type {DomainAuthentication, DomainAuthenticationResponse} from '@plunk/types';
import {Button, cn, FormDialog, FormDialogBody, Label} from '@plunk/ui';
import {
  Check,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  Clock,
  Globe,
  Minus,
  Plus,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react';
import Link from 'next/link';
import {type ReactNode, useId, useState} from 'react';

import {useDomainAuthentication, useDomains} from '../../lib/hooks/useDomains';
import {useProjectSetupState} from '../../lib/hooks/useProjectSetupState';
import {DomainInput, useAddDomain} from '../domains/AddDomain';
import {DeleteDomainDialog} from '../domains/DeleteDomainDialog';
import {DnsRecordsPanel, RecordList} from '../domains/DnsRecords';
import {PendingStatus, useDnsRecords, useDomainCheck, VerificationProgress} from '../domains/VerificationCheck';
import {FieldMessage} from '../FieldMessage';

import {SettingsPanel, type Verdict, VerdictHeader} from './SettingsPanel';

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

function Issue({
  title,
  children,
  records,
  domain,
}: {
  title: string;
  children: ReactNode;
  records?: DnsRecord[];
  domain: string;
}) {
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
        Bounces return through amazonses.com instead of {mailFromHost}, so SPF doesn&rsquo;t match your domain. These
        two records fix that.
      </Issue>,
    );
  }
  if (dmarc?.status === 'missing') {
    issues.push(
      <Issue key="dmarc" title="No DMARC record" records={[DMARC_STARTER]} domain={domain}>
        Gmail and Yahoo require DMARC from bulk senders. This record only reports and changes nothing about delivery.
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

function DomainRow({
  domain,
  auth,
  onDelete,
  refresh,
}: {
  domain: Domain;
  auth?: DomainAuthentication;
  onDelete: () => void;
  refresh: () => Promise<unknown>;
}) {
  const check = useDomainCheck(domain, refresh);
  const {verified} = check;
  const checks = verified && auth ? checksFor(auth) : null;
  const broken = checks?.some(check => check.severity === 'critical') ?? false;
  // Rows that need the customer start open; healthy ones stay out of the way.
  const [open, setOpen] = useState(!verified || broken);
  const [wasBroken, setWasBroken] = useState(broken);
  if (broken !== wasBroken) {
    setWasBroken(broken);
    if (broken) setOpen(true);
  }

  const {groups, mailFromHost} = useDnsRecords(domain, check.tokens);
  const panelId = `domain-panel-${domain.id}`;

  return (
    <li className="bg-white">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(value => !value)}
        className="cursor-pointer flex w-full flex-col gap-1.5 px-4 py-3 text-left transition-colors hover:bg-hover focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:outline-none focus-visible:ring-inset sm:flex-row sm:items-center sm:gap-4"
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
            <PendingStatus dns={check.dns} />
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
                justVerified={check.justVerified}
              />
            ) : (
              <ol>
                <Step number={1} title="Add these records at your DNS provider">
                  {check.tokens.length > 0 ? (
                    <DnsRecordsPanel
                      domain={domain.domain}
                      groups={groups}
                      mailFromHost={mailFromHost}
                      dns={check.dns}
                    />
                  ) : (
                    <p className="text-sm text-neutral-600">
                      The records are still being generated. Check back in a minute.
                    </p>
                  )}
                </Step>
                <Step number={2} title="Wait for verification" last>
                  <VerificationProgress domain={domain.domain} check={check} />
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

function verdict(domains: Domain[], authentication: DomainAuthenticationResponse | undefined): Verdict {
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
  const names = (list: Domain[]) => (list.length === 1 ? list[0]!.domain : `${list.length} domains`);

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
      title: `${names(pending)} ${pending.length === 1 ? 'isn’t' : 'aren’t'} verified yet`,
      body: 'Add the records below at your DNS provider. We’ll email you once it’s verified.',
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

/** Settings → Domains: whether mail is authenticated, then every domain with its DNS records. */
export function DomainsSettings({projectId}: {projectId: string}) {
  const {domains, mutate} = useDomains(projectId);
  const {authentication} = useDomainAuthentication(projectId, domains?.some(domain => domain.verified) ?? false);
  const {setupState} = useProjectSetupState(projectId);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<Domain | null>(null);

  const isReadyForFirst = setupState?.latestEmailStatus === null && (domains?.some(domain => domain.verified) ?? false);

  // Domains that still need the customer's action come first.
  const sortedDomains = domains && [...domains].sort((a, b) => Number(a.verified) - Number(b.verified));

  return (
    <SettingsPanel>
      <VerdictHeader verdict={sortedDomains && verdict(sortedDomains, authentication)}>
        {isReadyForFirst && (
          <Button asChild>
            <Link href="/onboarding/send">Send your first email</Link>
          </Button>
        )}
        <Button variant={isReadyForFirst ? 'outline' : 'default'} onClick={() => setAdding(true)}>
          <Plus />
          Add domain
        </Button>
      </VerdictHeader>

      {!!sortedDomains?.length && (
        <div className="px-6 pb-6">
          <ul className="divide-y divide-neutral-200 overflow-hidden rounded-lg border border-neutral-200">
            {sortedDomains.map(domain => (
              <DomainRow
                key={domain.id}
                domain={domain}
                auth={authentication?.[domain.id]}
                refresh={mutate}
                onDelete={() => setDeleting(domain)}
              />
            ))}
          </ul>
        </div>
      )}

      <FormDialog open={adding} onClose={() => setAdding(false)}>
        <AddDomainForm
          projectId={projectId}
          onAdded={async () => {
            await mutate();
            setAdding(false);
          }}
        />
      </FormDialog>

      <DeleteDomainDialog domain={deleting} onClose={() => setDeleting(null)} onDeleted={mutate} />
    </SettingsPanel>
  );
}

function AddDomainForm({projectId, onAdded}: {projectId: string; onAdded: () => Promise<void>}) {
  const form = useAddDomain(projectId, onAdded);
  const inputId = useId();

  return (
    <FormDialogBody
      icon={Globe}
      title="Add a domain"
      description="The domain you send from, like example.com. You’ll get the DNS records to add next."
      onSubmit={form.add}
      submitText="Add domain"
      busyText="Adding…"
      busy={form.isBusy}
    >
      <div className="space-y-1.5">
        <Label htmlFor={inputId}>Domain</Label>
        <DomainInput id={inputId} form={form} autoFocus />
        <FieldMessage error={form.error} />
      </div>
    </FormDialogBody>
  );
}
