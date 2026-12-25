import type {Domain} from '@plunk/db';
import {Button, IconSpinner, Label, Skeleton} from '@plunk/ui';
import {CircleCheck, Clock, ExternalLink} from 'lucide-react';
import {useId, useState} from 'react';

import {useActiveProject} from '../../lib/contexts/ActiveProjectProvider';
import {useDomainDns, useDomains} from '../../lib/hooks/useDomains';
import {canManageProject} from '../../lib/hooks/useProject';
import {DomainInput, useAddDomain} from '../domains/AddDomain';
import {DeleteDomainDialog} from '../domains/DeleteDomainDialog';
import {DnsRecordsPanel} from '../domains/DnsRecords';
import {useDnsRecords, useDomainCheck, VerificationCheck} from '../domains/VerificationCheck';
import {FieldMessage} from '../FieldMessage';

/** The domain step on the page itself: add one, get its DNS records, see it verified. */
export function DomainStep() {
  const {activeProject} = useActiveProject();
  const {domains, error, mutate} = useDomains(activeProject?.id);

  if (!activeProject || (!domains && !error)) return <Skeleton className="h-16 rounded-lg" />;

  if (!domains) {
    return (
      <p role="alert" className="text-sm text-red-600">
        Couldn’t load your domains. Reload the page to try again.
      </p>
    );
  }

  const canManage = canManageProject(activeProject);
  // One verified domain is enough to send, so an extra pending one doesn't hold up the setup.
  const domain = domains.find(({verified}) => verified) ?? domains[0];

  if (domain) return <AddedDomain key={domain.id} domain={domain} canManage={canManage} refresh={mutate} />;
  if (canManage) return <AddDomain projectId={activeProject.id} onAdded={mutate} />;
  return <p className="text-sm text-neutral-600">Only project admins can add a domain. Ask one to add it.</p>;
}

function AddDomain({projectId, onAdded}: {projectId: string; onAdded: () => Promise<unknown>}) {
  const form = useAddDomain(projectId, onAdded);
  const inputId = useId();

  return (
    <form
      noValidate
      className="space-y-1.5"
      onSubmit={e => {
        e.preventDefault();
        void form.add();
      }}
    >
      <Label htmlFor={inputId}>Domain</Label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="flex-1">
          <DomainInput id={inputId} form={form} />
        </div>
        <Button type="submit" disabled={form.isBusy}>
          {form.isBusy && <IconSpinner size="sm" />}
          {form.isBusy ? 'Adding…' : 'Add domain'}
        </Button>
      </div>
      <FieldMessage error={form.error} hint="You’ll get the DNS records to add next, right here." />
    </form>
  );
}

function AddedDomain({
  domain,
  canManage,
  refresh,
}: {
  domain: Domain;
  canManage: boolean;
  refresh: () => Promise<unknown>;
}) {
  const check = useDomainCheck(domain, refresh);
  const {groups, mailFromHost} = useDnsRecords(domain, check.tokens);
  const {provider} = useDomainDns(domain.id, !check.verified);
  const [deleting, setDeleting] = useState<Domain | null>(null);

  if (check.verified) {
    return (
      <p role="status" className="flex items-start gap-2 text-sm text-neutral-900">
        <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />
        <span className="min-w-0 break-words">
          Verified. You can send from any address at <span className="font-medium">{domain.domain}</span>.
        </span>
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p className="min-w-0 break-all text-sm font-medium text-neutral-900">{domain.domain}</p>
        <p className="flex items-center gap-1 text-xs text-amber-700">
          <Clock className="h-3.5 w-3.5" />
          Waiting for DNS
        </p>
      </div>

      <div className="space-y-2">
        <p className="text-sm text-pretty text-neutral-700">
          {provider ? (
            <>
              Add these records at{' '}
              <a
                href={provider.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-neutral-900 underline decoration-neutral-400 underline-offset-2 hover:decoration-neutral-900"
              >
                {provider.name}
                <ExternalLink aria-hidden className="h-3 w-3" />
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
              , where the DNS of {domain.domain} is managed.
              {/* A proxied DKIM record never verifies. */}
              {provider.name === 'Cloudflare' && ' Set the CNAME records to “DNS only”, with the proxy off.'}
            </>
          ) : (
            `Add these records where the DNS of ${domain.domain} is managed, usually where you bought it.`
          )}
        </p>
        {check.tokens.length > 0 ? (
          <DnsRecordsPanel domain={domain.domain} groups={groups} mailFromHost={mailFromHost} />
        ) : (
          <p className="text-sm text-neutral-600">The records are still being generated. Check back in a minute.</p>
        )}
      </div>

      <div className="space-y-3 border-t border-neutral-200 pt-4">
        <p className="text-sm text-pretty text-neutral-700">
          We check every few minutes and email you once it’s verified. You can do the other steps in the meantime.
        </p>
        <VerificationCheck check={check} />
      </div>

      {canManage && (
        <p className="text-xs text-neutral-500">
          Wrong domain?{' '}
          <button
            type="button"
            onClick={() => setDeleting(domain)}
            className="cursor-pointer rounded font-medium text-neutral-900 underline decoration-neutral-400 underline-offset-2 hover:decoration-neutral-900 focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:outline-none"
          >
            Delete it and add another
          </button>
        </p>
      )}

      <DeleteDomainDialog domain={deleting} onClose={() => setDeleting(null)} onDeleted={refresh} />
    </div>
  );
}
