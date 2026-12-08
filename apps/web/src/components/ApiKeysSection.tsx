import {API_KEY_RESOURCES, MAX_ACTIVE_API_KEYS} from '@plunk/shared';
import type {ApiKeyPermissions} from '@plunk/shared';
import type {ApiKeyList, ApiKeyMetadata, ProjectRecord} from '@plunk/types';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  cn,
  ConfirmDialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
} from '@plunk/ui';
import dayjs from 'dayjs';
import {Check, ChevronDown, Copy, KeyRound, MoreHorizontal, Plus, RefreshCw, X} from 'lucide-react';
import type {ReactNode} from 'react';
import {useEffect, useState} from 'react';
import {toast} from 'sonner';
import useSWR from 'swr';

import {formatRelativeTime} from '../lib/dateUtils';
import {usePersistentState} from '../lib/hooks/usePersistentState';
import {network} from '../lib/network';

import {ApiKeyFormDialog, maskedKey, RevokeApiKeyDialog, RollApiKeyDialog} from './ApiKeyDialogs';
import {CopiedSwap} from './CopiedSwap';

type View = 'active' | 'revoked';

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString(undefined, {day: 'numeric', month: 'short', year: 'numeric'});
}

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString(undefined, {dateStyle: 'medium', timeStyle: 'short'});
}

function isExpired(key: ApiKeyMetadata): boolean {
  return key.expiresAt !== null && new Date(key.expiresAt) <= new Date();
}

function isInactive(key: ApiKeyMetadata): boolean {
  return Boolean(key.revokedAt) || isExpired(key);
}

function grantedPermissions(key: ApiKeyMetadata) {
  const permissions = key.permissions as ApiKeyPermissions;
  return API_KEY_RESOURCES.filter(resource => permissions[resource.id]).map(resource => ({
    label: resource.label,
    level: permissions[resource.id]!,
  }));
}

/** The one state worth a coloured badge: anything that ends or ended the key. */
function StatusBadge({apiKey}: {apiKey: ApiKeyMetadata}) {
  if (apiKey.revokedAt) return <Badge variant="destructive">Revoked</Badge>;
  if (!apiKey.expiresAt) return null;
  if (isExpired(apiKey)) return <Badge>Expired</Badge>;
  const at = dayjs(apiKey.expiresAt);
  if (apiKey.replacedById) {
    return (
      <Badge variant="warning" title={formatDateTime(apiKey.expiresAt)}>
        Rolled · stops {at.fromNow()}
      </Badge>
    );
  }
  if (at.diff(dayjs(), 'day') < 7) {
    return (
      <Badge variant="warning" title={formatDateTime(apiKey.expiresAt)}>
        Expires {at.fromNow()}
      </Badge>
    );
  }
  return null;
}

/** The line under a key's name: enough to recognise it without opening it. */
function KeySummary({apiKey}: {apiKey: ApiKeyMetadata}) {
  const parts: ReactNode[] = [
    <code key="key" className="font-mono text-[13px] text-neutral-600">
      {maskedKey(apiKey)}
    </code>,
    apiKey.lastUsedAt ? (
      <span key="used" title={formatDateTime(apiKey.lastUsedAt)}>
        Used {formatRelativeTime(apiKey.lastUsedAt)}
      </span>
    ) : (
      <span key="used">Never used</span>
    ),
  ];
  if (apiKey.domainRestricted) {
    const [first, ...rest] = apiKey.domains;
    parts.push(
      <span key="domains" className={cn(!first && 'text-amber-700')}>
        {first
          ? `Sends from ${first.domain}${rest.length > 0 ? ` +${rest.length}` : ''}`
          : 'Can’t send: no domains left'}
      </span>,
    );
  }

  return (
    // Stacked on phones, so a separator never dangles at the end of a wrapped line.
    <p className="mt-1 flex flex-col gap-y-0.5 text-sm text-neutral-500 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-2">
      {parts.map((part, index) => (
        <span key={index} className="contents">
          {index > 0 && (
            <span aria-hidden className="hidden text-neutral-300 sm:inline">
              ·
            </span>
          )}
          {part}
        </span>
      ))}
    </p>
  );
}

function DetailGroup({title, children}: {title: string; children: ReactNode}) {
  return (
    <div className="min-w-0">
      <h4 className="mb-2.5 text-xs font-medium text-neutral-500">{title}</h4>
      {children}
    </div>
  );
}

function DetailRow({label, children}: {label: string; children: ReactNode}) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1">
      <dt className="shrink-0 text-neutral-600">{label}</dt>
      <dd className="min-w-0 text-right text-neutral-900">{children}</dd>
    </div>
  );
}

/** Everything about one key, opened from its row: access, where it sends from, and its history. */
function KeyDetails({apiKey, replacement}: {apiKey: ApiKeyMetadata; replacement?: ApiKeyMetadata}) {
  const granted = grantedPermissions(apiKey);
  const withoutAccess = API_KEY_RESOURCES.length - granted.length;

  return (
    <div className="mt-4 grid gap-x-10 gap-y-6 border-t border-neutral-100 pt-4 text-sm md:grid-cols-3">
      <DetailGroup title="Access">
        {apiKey.fullAccess ? (
          <p className="text-neutral-900">
            Full access
            <span className="mt-0.5 block text-neutral-500">Everything the API can do in this project.</span>
          </p>
        ) : (
          <dl>
            {granted.map(permission => (
              <DetailRow key={permission.label} label={permission.label}>
                {permission.level === 'write' ? 'Read and write' : 'Read'}
              </DetailRow>
            ))}
            {withoutAccess > 0 && (
              <p className="pt-1 text-neutral-500">
                No access to the other {withoutAccess} {withoutAccess === 1 ? 'resource' : 'resources'}.
              </p>
            )}
          </dl>
        )}
      </DetailGroup>

      <DetailGroup title="Sending domains">
        {!apiKey.domainRestricted ? (
          <p className="text-neutral-900">
            Any domain
            <span className="mt-0.5 block text-neutral-500">Every verified domain in this project.</span>
          </p>
        ) : apiKey.domains.length === 0 ? (
          <p className="text-amber-700">Its domains were removed, so it can’t send. Edit it to pick new ones.</p>
        ) : (
          <ul className="space-y-1">
            {apiKey.domains.map(domain => (
              <li key={domain.id} className="truncate py-1 text-neutral-900">
                {domain.domain}
              </li>
            ))}
          </ul>
        )}
      </DetailGroup>

      <DetailGroup title="History">
        <dl>
          <DetailRow label="Created">
            <span title={formatDateTime(apiKey.createdAt)}>{formatDate(apiKey.createdAt)}</span>
          </DetailRow>
          {apiKey.createdByEmail && (
            <DetailRow label="By">
              <span className="block truncate">{apiKey.createdByEmail}</span>
            </DetailRow>
          )}
          <DetailRow label="Last used">
            {apiKey.lastUsedAt ? (
              <span title={formatDateTime(apiKey.lastUsedAt)}>{formatRelativeTime(apiKey.lastUsedAt)}</span>
            ) : (
              'Never'
            )}
          </DetailRow>
          {apiKey.revokedAt ? (
            <>
              <DetailRow label="Revoked">
                <span title={formatDateTime(apiKey.revokedAt)}>{formatDate(apiKey.revokedAt)}</span>
              </DetailRow>
              {apiKey.revokedByEmail && (
                <DetailRow label="By">
                  <span className="block truncate">{apiKey.revokedByEmail}</span>
                </DetailRow>
              )}
            </>
          ) : (
            <DetailRow label={isExpired(apiKey) ? 'Expired' : apiKey.replacedById ? 'Stops' : 'Expires'}>
              {apiKey.expiresAt ? formatDateTime(apiKey.expiresAt) : 'Never'}
            </DetailRow>
          )}
        </dl>
        {apiKey.revokeReason && <p className="mt-2 text-neutral-600">“{apiKey.revokeReason}”</p>}
        {apiKey.replacedById && !apiKey.revokedAt && (
          <p className="mt-2 text-neutral-500">
            Rolled{replacement ? ` into ${maskedKey(replacement)}` : ''}. Both keys work until then.
          </p>
        )}
        {apiKey.format === 'LEGACY' && (
          <p className="mt-2 text-neutral-500">The project’s key from before multiple keys.</p>
        )}
      </DetailGroup>
    </div>
  );
}

function KeyItem({
  apiKey,
  replacement,
  expanded,
  onToggle,
  canManage,
  onEdit,
  onRoll,
  onRevoke,
}: {
  apiKey: ApiKeyMetadata;
  replacement?: ApiKeyMetadata;
  expanded: boolean;
  onToggle: () => void;
  canManage: boolean;
  onEdit: () => void;
  onRoll: () => void;
  onRevoke: () => void;
}) {
  const inactive = isInactive(apiKey);
  const headingId = `api-key-${apiKey.id}`;
  const detailsId = `api-key-details-${apiKey.id}`;

  return (
    <li aria-labelledby={headingId} className="px-6 py-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
            <h3
              id={headingId}
              className={cn('truncate text-sm font-semibold', inactive ? 'text-neutral-500' : 'text-neutral-900')}
            >
              {apiKey.name}
            </h3>
            <Badge variant="neutral" className="shrink-0 border-neutral-200">
              {apiKey.fullAccess ? 'Full access' : 'Custom access'}
            </Badge>
            <StatusBadge apiKey={apiKey} />
          </div>
          <KeySummary apiKey={apiKey} />
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={expanded}
            aria-controls={detailsId}
            aria-label={`Details for ${apiKey.name}`}
            onClick={onToggle}
            className="text-neutral-600"
          >
            <span className="hidden sm:inline">Details</span>
            <ChevronDown className={cn('transition-transform duration-150', expanded && 'rotate-180')} />
          </Button>
          {canManage && !inactive && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Actions for ${apiKey.name}`}
                  className="w-8 px-0 text-neutral-500"
                >
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem onClick={onEdit}>Edit access</DropdownMenuItem>
                {!apiKey.replacedById && <DropdownMenuItem onClick={onRoll}>Roll key</DropdownMenuItem>}
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-red-600 focus:text-red-600" onClick={onRevoke}>
                  Revoke key
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      {expanded && (
        <div id={detailsId}>
          <KeyDetails apiKey={apiKey} replacement={replacement} />
        </div>
      )}
    </li>
  );
}

/** The public key: shown in full, because it's meant to be public. */
function PublicKey({project, canManage, onRoll}: {project: ProjectRecord; canManage: boolean; onRoll: () => void}) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(project.public);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Couldn’t copy. Select the key and copy it yourself.');
    }
  };

  return (
    <section aria-labelledby="public-key-heading" className="border-t border-neutral-200 px-6 py-5">
      <h3 id="public-key-heading" className="text-sm font-semibold text-neutral-900">
        Public key
      </h3>
      <p className="mt-1 text-sm text-neutral-500">Only tracks events, so it’s safe to use in browser and app code.</p>
      <div className="mt-3 flex items-center gap-2">
        <code className="flex h-9 min-w-0 flex-1 items-center truncate rounded-lg border border-neutral-200 bg-neutral-50 px-3 font-mono text-xs text-neutral-900 select-all">
          <span className="truncate">{project.public}</span>
        </code>
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => void copy()}
          aria-label={copied ? 'Public key copied' : 'Copy public key'}
          title="Copy"
          className="h-9 w-9 shrink-0 overflow-hidden"
        >
          <CopiedSwap
            copied={copied}
            idle={<Copy className="h-4 w-4" />}
            done={<Check className="h-4 w-4 text-green-600" />}
          />
        </Button>
        {canManage && (
          <Button type="button" variant="outline" onClick={onRoll} className="h-9 shrink-0">
            <RefreshCw />
            Roll
          </Button>
        )}
      </div>
    </section>
  );
}

/**
 * Settings → General → API keys: the project's secret keys, one row each with its details opened in
 * place, and the public key below them. Members see the same list without the create button or the
 * row menus.
 */
export function ApiKeysSection({
  project,
  canManage,
  onProjectChange,
}: {
  project: ProjectRecord;
  canManage: boolean;
  onProjectChange: (project: ProjectRecord) => void;
}) {
  const [view, setView] = useState<View>('active');
  const {data, mutate, isLoading} = useSWR<{data: ApiKeyList}>(`/projects/${project.id}/api-keys?status=active`);
  const {data: revokedData, mutate: mutateRevoked} = useSWR<{data: ApiKeyList}>(
    view === 'revoked' ? `/projects/${project.id}/api-keys?status=revoked` : null,
  );

  const [expanded, setExpanded] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<ApiKeyMetadata | null>(null);
  const [rolling, setRolling] = useState<ApiKeyMetadata | null>(null);
  const [revoking, setRevoking] = useState<ApiKeyMetadata | null>(null);
  const [rollingPublic, setRollingPublic] = useState(false);
  // Read after mount, but the notice also waits for the key list, so a dismissed one doesn't flash.
  const [legacyNotice, setLegacyNotice] = usePersistentState(
    `plunk:api-keys:legacy-banner:${project.id}`,
    'shown',
    (value): value is 'shown' | 'dismissed' => value === 'dismissed',
  );

  // Links elsewhere (home, command palette, SMTP tab) point at #api-keys; the section renders after
  // the page's data loads, so the browser's own jump to the hash has already missed it.
  useEffect(() => {
    if (window.location.hash === '#api-keys') {
      document.getElementById('api-keys')?.scrollIntoView({block: 'start'});
    }
  }, []);

  const refresh = () => {
    void mutate();
    void mutateRevoked();
  };

  const activeKeys = data?.data.keys ?? [];
  const counts = data?.data.counts;
  const keys = view === 'active' ? activeKeys : (revokedData?.data.keys ?? []);
  const byId = new Map(activeKeys.map(key => [key.id, key]));
  const hasLegacy = activeKeys.some(key => key.format === 'LEGACY');
  const atLimit = (counts?.active ?? 0) >= MAX_ACTIVE_API_KEYS;
  const showViewSwitch = (counts?.inactive ?? 0) > 0 || view === 'revoked';

  const rollPublicKey = async () => {
    try {
      const response = await network.fetch<{data: ProjectRecord}>('POST', `/projects/${project.id}/public-key/roll`);
      onProjectChange(response.data);
      toast.success('Public key rolled');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Couldn’t roll the public key. Try again.');
    }
  };

  return (
    <Card id="api-keys" className="scroll-mt-24">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>API keys</CardTitle>
            <CardDescription>
              Secret keys call the API from your server. Each one is shown once, when it’s created.
            </CardDescription>
          </div>
          {canManage && (
            <Button
              type="button"
              onClick={() => setCreating(true)}
              disabled={atLimit}
              title={atLimit ? `A project can have ${MAX_ACTIVE_API_KEYS} active keys. Revoke one first.` : undefined}
            >
              <Plus />
              Create API key
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="p-0">
        {canManage && hasLegacy && legacyNotice === 'shown' && (
          <div className="mx-6 mb-5 flex items-start gap-3 rounded-lg border border-neutral-200 bg-neutral-50 px-4 py-3">
            <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500" aria-hidden />
            <p className="flex-1 text-sm text-pretty text-neutral-700">
              Secret keys are now shown only once. Your existing key keeps working as “Default”. Roll it if you need the
              value again.
            </p>
            <button
              type="button"
              aria-label="Dismiss"
              className="-m-1 rounded p-1 text-neutral-500 transition-colors hover:text-neutral-900 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              onClick={() => setLegacyNotice('dismissed')}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {view === 'revoked' && (
          <div className="flex items-center justify-between gap-3 border-t border-neutral-200 px-6 py-3">
            <p className="text-sm text-neutral-600">Revoked and expired keys. They no longer work.</p>
            <Button
              variant="ghost"
              size="sm"
              className="text-neutral-600"
              onClick={() => {
                setView('active');
                setExpanded(null);
              }}
            >
              Back to active keys
            </Button>
          </div>
        )}

        {isLoading && !data ? (
          <p className="border-t border-neutral-200 px-6 py-6 text-sm text-neutral-500">Loading keys…</p>
        ) : keys.length === 0 ? (
          <div className="border-t border-neutral-200">
            <EmptyState
              icon={KeyRound}
              title="No secret keys"
              description={
                canManage
                  ? 'Create one to send email and manage contacts from your server.'
                  : 'An admin of this project can create one.'
              }
            />
          </div>
        ) : (
          <ul className="divide-y divide-neutral-200 border-t border-neutral-200">
            {keys.map(key => (
              <KeyItem
                key={key.id}
                apiKey={key}
                replacement={key.replacedById ? byId.get(key.replacedById) : undefined}
                expanded={expanded === key.id}
                onToggle={() => setExpanded(current => (current === key.id ? null : key.id))}
                canManage={canManage}
                onEdit={() => setEditing(key)}
                onRoll={() => setRolling(key)}
                onRevoke={() => setRevoking(key)}
              />
            ))}
          </ul>
        )}

        {view === 'active' && showViewSwitch && (
          <div className="border-t border-neutral-200 px-6 py-3">
            <Button
              variant="ghost"
              size="sm"
              className="-ml-3 text-neutral-600"
              onClick={() => {
                setView('revoked');
                setExpanded(null);
              }}
            >
              Show revoked and expired ({counts?.inactive ?? 0})
            </Button>
          </div>
        )}

        <PublicKey project={project} canManage={canManage} onRoll={() => setRollingPublic(true)} />
      </CardContent>

      <ApiKeyFormDialog
        projectId={project.id}
        open={creating || editing !== null}
        onOpenChange={open => {
          if (!open) {
            setCreating(false);
            setEditing(null);
          }
        }}
        existing={editing}
        onSaved={refresh}
      />
      <RollApiKeyDialog projectId={project.id} apiKey={rolling} onClose={() => setRolling(null)} onRolled={refresh} />
      <RevokeApiKeyDialog
        projectId={project.id}
        apiKey={revoking}
        onClose={() => setRevoking(null)}
        onRevoked={refresh}
      />
      <ConfirmDialog
        open={rollingPublic}
        onOpenChange={setRollingPublic}
        onConfirm={rollPublicKey}
        title="Roll the public key?"
        description="The current public key stops working now. Update it everywhere you track events from the browser or an app."
        icon={RefreshCw}
        confirmText="Roll public key"
        loadingText="Rolling…"
      />
    </Card>
  );
}
