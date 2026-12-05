import {useEffect, useState} from 'react';
import type {ReactNode} from 'react';
import {useForm} from 'react-hook-form';
import {zodResolver} from '@hookform/resolvers/zod';
import type {Domain} from '@plunk/db';
import {DomainSchemas} from '@plunk/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  EmptyState,
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  IconSpinner,
  Input,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@plunk/ui';
import {Check, CheckCircle2, ChevronDown, Clock, Copy, Download, Globe, RefreshCw, Trash2} from 'lucide-react';
import {buildDnsRecordGroups, quoteTxt, toZoneFile} from '../lib/dnsRecords';
import type {DnsRecord, DnsRecordGroup} from '../lib/dnsRecords';
import {useConfig} from '../lib/hooks/useConfig';
import {useAddDomain, useCheckDomainVerification, useDomains, useRemoveDomain} from '../lib/hooks/useDomains';
import {StatusMessage} from './StatusMessage';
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
        className="flex w-full items-center gap-1.5 py-2.5 text-left text-xs font-medium text-neutral-700 transition-colors hover:text-neutral-900"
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

function ZoneFileDownload({domain, groups}: {domain: string; groups: DnsRecordGroup[]}) {
  const [downloaded, flagDownloaded] = useTransientFlag(COPIED_FEEDBACK_MS);
  const count = (key: DnsRecordGroup['key']) => groups.find(group => group.key === key)?.records.length ?? 0;
  const sendingCount = count('sending');
  const mailFromCount = count('mail-from');
  const contents =
    `the ${sendingCount} sending records` + (mailFromCount > 0 ? ` and the ${mailFromCount} MAIL FROM records` : '');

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
    <div className="space-y-3 py-1">
      <p className="max-w-prose text-sm text-neutral-700">
        Download a zone file with {contents}, then import it at your DNS provider. On Cloudflare, that&rsquo;s DNS
        &rarr; Records &rarr; Import and Export.
      </p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-label={downloaded ? 'Zone file downloaded' : `Download ${domain}.zone`}
        onClick={download}
      >
        <CopiedSwap
          copied={downloaded}
          idle={
            <span className="inline-flex items-center gap-1.5">
              <Download className="h-4 w-4" />
              Download {domain}.zone
            </span>
          }
          done={
            <span className="inline-flex items-center gap-1.5">
              <Check className="h-4 w-4 text-green-600" />
              Downloaded
            </span>
          }
        />
      </Button>
      {count('inbound') > 0 && (
        <p className="text-xs text-neutral-500">
          The inbound email record is left out: it changes where all mail to {domain} is delivered.
        </p>
      )}
    </div>
  );
}

function DnsRecordsPanel({domain, groups, mailFromHost}: {domain: string; groups: DnsRecordGroup[]; mailFromHost: string}) {
  const sending = groups.find(group => group.key === 'sending');
  const mailFrom = groups.find(group => group.key === 'mail-from');
  const inbound = groups.find(group => group.key === 'inbound');

  return (
    <Tabs defaultValue="manual">
      <TabsList className="h-8 p-0.5" aria-label="How to add the records">
        <TabsTrigger value="manual" className="px-2.5 py-1 text-xs">
          Add by hand
        </TabsTrigger>
        <TabsTrigger value="import" className="px-2.5 py-1 text-xs">
          Import a zone file
        </TabsTrigger>
      </TabsList>

      <TabsContent value="manual" className="mt-3">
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
      </TabsContent>

      <TabsContent value="import" className="mt-3">
        <ZoneFileDownload domain={domain} groups={groups} />
      </TabsContent>
    </Tabs>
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

interface CheckOutcome {
  tone: 'neutral' | 'error';
  message: string;
}

function DomainItem({
  domain,
  mailFromSubdomain,
  sesRegion,
  onDelete,
  refresh,
}: {
  domain: Domain;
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
  const [showRecords, setShowRecords] = useState(false);
  // Set by a manual check that found the domain verified, so the confirmation lands on this row.
  const [justVerified, setJustVerified] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timeout = setTimeout(() => setCooldown(seconds => seconds - 1), 1000);
    return () => clearTimeout(timeout);
  }, [cooldown]);

  const verified = domain.verified || live?.verified === true;
  const tokens = live?.tokens ?? (Array.isArray(domain.dkimTokens) ? (domain.dkimTokens as string[]) : []);
  const groups = buildDnsRecordGroups({dkimTokens: tokens, mailFromSubdomain, sesRegion});
  const mailFromHost = `${mailFromSubdomain}.${domain.domain}`;
  const headingId = `domain-${domain.id}`;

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

  const deleteButton = (
    <Button
      variant="ghost"
      size="sm"
      aria-label={`Delete ${domain.domain}`}
      title="Delete domain"
      onClick={onDelete}
      className="w-8 shrink-0 px-0 text-neutral-400 hover:bg-red-50 hover:text-red-600"
    >
      <Trash2 />
    </Button>
  );

  if (verified) {
    return (
      <section aria-labelledby={headingId} className="px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <h3 id={headingId} className="truncate text-sm font-semibold text-neutral-900">
              {domain.domain}
            </h3>
            <Badge variant="success" className="flex shrink-0 items-center gap-1">
              <CheckCircle2 className="h-3 w-3" />
              Verified
            </Badge>
          </div>
          {tokens.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              aria-expanded={showRecords}
              onClick={() => setShowRecords(value => !value)}
              className="shrink-0 text-neutral-600"
            >
              DNS records
              <ChevronDown className={`transition-transform ${showRecords ? 'rotate-180' : ''}`} />
            </Button>
          )}
          {deleteButton}
        </div>
        <p role="status" className="text-xs text-green-700">
          {justVerified && <span className="mt-1 block">You can now send from any address at {domain.domain}.</span>}
        </p>
        {showRecords && (
          <div className="mt-4">
            <DnsRecordsPanel domain={domain.domain} groups={groups} mailFromHost={mailFromHost} />
          </div>
        )}
      </section>
    );
  }

  return (
    <section aria-labelledby={headingId} className="bg-neutral-50 px-6 py-5">
      <div className="flex items-center gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <h3 id={headingId} className="truncate text-sm font-semibold text-neutral-900">
            {domain.domain}
          </h3>
          <Badge variant="warning" className="flex shrink-0 items-center gap-1">
            <Clock className="h-3 w-3" />
            Pending
          </Badge>
        </div>
        {deleteButton}
      </div>

      <ol className="mt-5">
        <Step number={1} title="Add these records at your DNS provider">
          {tokens.length > 0 ? (
            <DnsRecordsPanel domain={domain.domain} groups={groups} mailFromHost={mailFromHost} />
          ) : (
            <p className="text-sm text-neutral-600">The records are still being generated. Check back in a minute.</p>
          )}
        </Step>
        <Step number={2} title="Wait for verification" last>
          <p className="text-sm text-neutral-700">
            We check every few minutes, so you can leave this page. DNS changes can take up to 48 hours.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            <Button variant="outline" size="sm" onClick={check} disabled={checking || cooldown > 0} className="bg-white">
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
        </Step>
      </ol>
    </section>
  );
}

interface DomainsSettingsProps {
  projectId: string;
}

export function DomainsSettings({projectId}: DomainsSettingsProps) {
  const {domains, mutate: mutateDomains, isLoading} = useDomains(projectId);
  const {addDomain} = useAddDomain();
  const {removeDomain} = useRemoveDomain();
  const {data: config} = useConfig();

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showRemoveDialog, setShowRemoveDialog] = useState(false);
  const [domainToRemove, setDomainToRemove] = useState<{id: string; name: string} | null>(null);

  const form = useForm<{domain: string}>({
    resolver: zodResolver(DomainSchemas.create.omit({projectId: true})),
    defaultValues: {domain: ''},
  });

  const showMessage = (type: 'success' | 'error', message: string) => {
    if (type === 'success') {
      setSuccessMessage(message);
      setErrorMessage(null);
      setTimeout(() => setSuccessMessage(null), 5000);
    } else {
      setErrorMessage(message);
      setSuccessMessage(null);
    }
  };

  const onSubmit = async (values: {domain: string}) => {
    try {
      setErrorMessage(null);
      await addDomain(projectId, values.domain);
      await mutateDomains();
      form.reset();
      showMessage('success', `Domain ${values.domain} added. Add the DNS records below to verify it.`);
    } catch (error) {
      showMessage(
        'error',
        error instanceof Error ? error.message : 'Couldn’t add the domain. Check the spelling and try again.',
      );
    }
  };

  const handleRemoveDomain = async () => {
    if (!domainToRemove) return;

    try {
      await removeDomain(domainToRemove.id);
      await mutateDomains();
      showMessage('success', `Domain ${domainToRemove.name} deleted`);
    } catch (error) {
      showMessage('error', error instanceof Error ? error.message : 'Couldn’t delete the domain. Try again.');
    }
  };

  // Domains that still need the customer's action come first.
  const sortedDomains = [...(domains ?? [])].sort((a, b) => Number(a.verified) - Number(b.verified));

  return (
    <div>
      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Domains</CardTitle>
          <CardDescription>Send from your own address instead of a Plunk one.</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="flex items-start gap-2">
              <FormField
                control={form.control}
                name="domain"
                render={({field}) => (
                  <FormItem className="min-w-0 flex-1 space-y-1">
                    <FormLabel className="sr-only">Domain</FormLabel>
                    <FormControl>
                      <Input placeholder="example.com" autoComplete="off" spellCheck={false} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button type="submit" disabled={form.formState.isSubmitting} className="shrink-0">
                {form.formState.isSubmitting ? 'Adding…' : 'Add domain'}
              </Button>
            </form>
          </Form>

          {/* Applies only while a message is mounted, so no empty gap is reserved. */}
          <div className="[&>*]:mt-3">
            <StatusMessage success={successMessage} error={errorMessage} />
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <IconSpinner />
            </div>
          ) : sortedDomains.length === 0 ? (
            <EmptyState
              icon={Globe}
              title="No domains added"
              description="Add a custom domain above to send emails from your own address."
            />
          ) : (
            // Full-bleed rows: the pending band reaches the card's edges instead of nesting a box.
            <div className="-mx-6 -mb-6 mt-6 divide-y divide-neutral-200 border-t border-neutral-200">
              {sortedDomains.map(domain => (
                <DomainItem
                  key={domain.id}
                  domain={domain}
                  mailFromSubdomain={config?.aws?.mailFromSubdomain ?? 'plunk'}
                  sesRegion={config?.aws?.sesRegion}
                  refresh={mutateDomains}
                  onDelete={() => {
                    setDomainToRemove({id: domain.id, name: domain.domain});
                    setShowRemoveDialog(true);
                  }}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={showRemoveDialog}
        onOpenChange={setShowRemoveDialog}
        onConfirm={handleRemoveDomain}
        title={`Delete ${domainToRemove?.name}?`}
        description="You'll stop being able to send from this address until you add and verify it again."
        confirmText="Delete domain"
        variant="destructive"
      />
    </div>
  );
}
