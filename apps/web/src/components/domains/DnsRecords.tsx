import {type DnsRecord, type DnsRecordGroup, quoteTxt, toDnsMessage, toZoneFile} from '@plunk/shared';
import {cn} from '@plunk/ui';
import type {DnsProvider, DnsRecordCheck, DomainDnsResponse} from '@plunk/types';
import {Check, ChevronDown, CircleAlert, Clock, Copy, Download, type LucideIcon} from 'lucide-react';
import {type ReactNode, useState} from 'react';

import {downloadText} from '../../lib/downloadText';
import {useCopy, useTransientFlag} from '../../lib/hooks/useCopy';
import {CopiedSwap} from '../CopiedSwap';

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

/** The whole value is the click target: a DNS value is long and fiddly to hit with a small icon. */
function CopyField({field}: {field: DnsField}) {
  const {copied, copy} = useCopy();

  return (
    <div className="contents">
      <dt className="py-1 text-[11px] leading-5 text-neutral-500">{field.label}</dt>
      <dd className="col-span-3 grid grid-cols-subgrid">
        <button
          type="button"
          aria-label={`Copy ${field.label.toLowerCase()}: ${field.value}`}
          onClick={() => void copy(field.value)}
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

/** What is wrong with a record that is there but can't work, and how to fix it. */
function recordProblem({status, found}: DnsRecordCheck, name: string, provider: DnsProvider | null): ReactNode {
  const at = provider ? ` at ${provider.name}` : '';
  const code = (text: string) => <span className="break-all font-mono text-neutral-900">{text}</span>;

  switch (status) {
    case 'different':
      return <>Has another value: {code(found ?? '')}. Replace it with the value above.</>;
    case 'misplaced':
      return found?.startsWith(`${name}.`) ? (
        <>
          The domain is in the name twice. Remove {code(found.slice(name.length))} from the end of the name{at}.
        </>
      ) : (
        <>
          Added as {code(found ?? '')}. The full name should be {code(name)}.
        </>
      );
    case 'proxied':
      return <>The proxy is on, which hides the record. Set it to “DNS only”{at}.</>;
    default:
      return null;
  }
}

function RecordStatus({check, name, provider}: {check: DnsRecordCheck; name: string; provider: DnsProvider | null}) {
  const problem = recordProblem(check, name, provider);

  return (
    <div className="contents">
      <dt className="py-1 text-[11px] leading-5 text-neutral-500">Status</dt>
      <dd className="col-span-3 flex items-start gap-1.5 py-1 text-xs leading-5">
        {check.status === 'found' ? (
          <>
            <Check aria-hidden className="mt-1 h-3 w-3 shrink-0 text-green-600" strokeWidth={2.5} />
            <span className="text-green-700">Found</span>
          </>
        ) : problem ? (
          <>
            <CircleAlert aria-hidden className="mt-1 h-3 w-3 shrink-0 text-red-600" />
            <span className="min-w-0 text-pretty text-neutral-700">{problem}</span>
          </>
        ) : (
          <>
            <Clock aria-hidden className="mt-1 h-3 w-3 shrink-0 text-neutral-400" />
            <span className="text-neutral-600">Not found yet</span>
          </>
        )}
      </dd>
    </div>
  );
}

/**
 * Type, label, value, copy: subgrids keep every copy icon in a list in one column. With `dns`, each
 * record says whether it is there.
 */
export function RecordList({records, domain, dns}: {records: DnsRecord[]; domain: string; dns?: DomainDnsResponse}) {
  const checkOf = (record: DnsRecord) =>
    dns?.records.find(({key, status}) => key === record.key && status !== 'unknown');

  return (
    <div className="grid grid-cols-[3rem_4rem_minmax(0,max-content)_auto_1fr] gap-x-2 divide-y divide-neutral-200/70">
      {records.map(record => {
        const check = checkOf(record);
        return (
          <div key={record.key} className="col-span-full grid grid-cols-subgrid py-2">
            <code className="py-1 text-[11px] font-semibold leading-5 text-neutral-900">{record.type}</code>
            <dl className="col-span-4 grid grid-cols-subgrid">
              {recordFields(record, domain).map(field => (
                <CopyField key={field.label} field={field} />
              ))}
              {check && (
                <RecordStatus check={check} name={`${record.name}.${domain}`} provider={dns?.provider ?? null} />
              )}
            </dl>
          </div>
        );
      })}
    </div>
  );
}

function OptionalRecords({
  title,
  description,
  label = 'Optional',
  children,
}: {
  title: string;
  description: string;
  label?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="border-t border-neutral-200">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(value => !value)}
        className="cursor-pointer flex w-full items-center gap-1.5 py-2.5 text-left text-xs font-medium text-neutral-700 transition-colors hover:text-neutral-900"
      >
        <ChevronDown
          className={cn('h-3.5 w-3.5 shrink-0 text-neutral-400 transition-transform', !open && '-rotate-90')}
        />
        {title}
        <span className="ml-auto font-normal text-neutral-500">{label}</span>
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

/** Another route to the same records, so it stays one quiet line under them. */
function RecordsShortcut({
  lead,
  icon: Icon,
  label,
  doneLabel,
  done,
  onClick,
}: {
  lead: string;
  icon: LucideIcon;
  label: string;
  doneLabel: string;
  done: boolean;
  onClick: () => void;
}) {
  return (
    <p className="flex flex-wrap items-center gap-x-1 text-xs text-neutral-500">
      {lead}
      <button
        type="button"
        onClick={onClick}
        className="group cursor-pointer inline-flex items-center gap-1 rounded font-medium text-neutral-900 focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:outline-none"
      >
        <CopiedSwap
          copied={done}
          idle={
            <span className="inline-flex items-center gap-1">
              <Icon className="h-3 w-3" />
              {/* Underlines don't reach into inline-flex children, so the label carries its own. */}
              <span className="underline decoration-neutral-400 underline-offset-2 group-hover:decoration-neutral-900">
                {label}
              </span>
            </span>
          }
          done={
            <span className="inline-flex items-center gap-1">
              <Check className="h-3 w-3 text-green-600" />
              {doneLabel}
            </span>
          }
        />
      </button>
    </p>
  );
}

export function DnsRecordsPanel({
  domain,
  groups,
  mailFromHost,
  dns,
}: {
  domain: string;
  groups: DnsRecordGroup[];
  mailFromHost: string;
  dns?: DomainDnsResponse;
}) {
  const sending = groups.find(group => group.key === 'sending');
  const mailFrom = groups.find(group => group.key === 'mail-from');
  const inbound = groups.find(group => group.key === 'inbound');
  const [downloaded, flagDownloaded] = useTransientFlag();
  const {copied, copy} = useCopy();

  return (
    <div>
      <p className="text-xs text-neutral-500">
        Click a value to copy it. Names are relative to {domain}; add it back if your provider asks for the full name.
      </p>
      {sending && <RecordList records={sending.records} domain={domain} dns={dns} />}
      {mailFrom && (
        <OptionalRecords
          title="Custom MAIL FROM domain"
          label={
            mailFrom.records.every(({key}) => dns?.records.some(r => r.key === key && r.status === 'found'))
              ? 'Found'
              : 'Recommended'
          }
          description={`Routes bounces and complaints through ${mailFromHost} and improves deliverability.`}
        >
          <RecordList records={mailFrom.records} domain={domain} dns={dns} />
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
      <div className="mt-3 space-y-1.5 border-t border-neutral-200 pt-3">
        <RecordsShortcut
          lead="Or import them in one go:"
          icon={Download}
          label={`Download ${domain}.zone`}
          doneLabel="Downloaded"
          done={downloaded}
          onClick={() => {
            downloadText(`${domain}.zone`, toZoneFile(domain, groups));
            flagDownloaded();
          }}
        />
        <RecordsShortcut
          lead="Someone else manages the DNS?"
          icon={Copy}
          label="Copy the records as a message"
          doneLabel="Copied"
          done={copied}
          onClick={() => void copy(toDnsMessage(domain, groups))}
        />
      </div>
    </div>
  );
}
