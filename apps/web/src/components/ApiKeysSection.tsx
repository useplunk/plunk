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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@plunk/ui';
import dayjs from 'dayjs';
import {Check, ChevronRight, Copy, KeyRound, MoreHorizontal, Plus, RefreshCw, X} from 'lucide-react';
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

function isInactive(key: ApiKeyMetadata): boolean {
  return Boolean(key.revokedAt) || (key.expiresAt !== null && new Date(key.expiresAt) <= new Date());
}

function grantedPermissions(key: ApiKeyMetadata) {
  const permissions = key.permissions as ApiKeyPermissions;
  return API_KEY_RESOURCES.filter(resource => permissions[resource.id]).map(resource => ({
    label: resource.label,
    level: permissions[resource.id]!,
  }));
}

function accessSummary(key: ApiKeyMetadata): string {
  if (key.fullAccess) return 'Full access';
  const count = grantedPermissions(key).length;
  return `Custom · ${count} ${count === 1 ? 'resource' : 'resources'}`;
}

function domainsSummary(key: ApiKeyMetadata): string {
  if (!key.domainRestricted) return 'Any domain';
  const [first, ...rest] = key.domains;
  if (!first) return 'No domains left';
  return rest.length > 0 ? `${first.domain} +${rest.length}` : first.domain;
}

/** The expiry column: quiet when it's far off, amber when the key stops working within a week. */
function ExpiryCell({apiKey}: {apiKey: ApiKeyMetadata}) {
  if (apiKey.revokedAt) return <span className="text-neutral-500">Revoked {formatDate(apiKey.revokedAt)}</span>;
  if (!apiKey.expiresAt) return <span className="text-neutral-500">Never</span>;
  const at = dayjs(apiKey.expiresAt);
  if (at.isBefore(dayjs())) return <span className="text-neutral-500">Expired {formatDate(apiKey.expiresAt)}</span>;
  if (apiKey.replacedById || at.diff(dayjs(), 'day') < 7) {
    return (
      <span className="text-amber-700" title={formatDateTime(apiKey.expiresAt)}>
        {apiKey.replacedById ? 'Rolled, ends ' : ''}
        {at.fromNow()}
      </span>
    );
  }
  return <span className="text-neutral-700">{formatDate(apiKey.expiresAt)}</span>;
}

function Detail({label, children}: {label: string; children: ReactNode}) {
  return (
    <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-4 py-1.5 sm:grid-cols-[6.5rem_minmax(0,1fr)]">
      <dt className="text-[13px] text-neutral-500">{label}</dt>
      <dd className="min-w-0 text-[13px] text-neutral-900">{children}</dd>
    </div>
  );
}

/** Everything about one key, opened from its row: what the list can only summarise. */
function KeyDetails({apiKey, replacement}: {apiKey: ApiKeyMetadata; replacement?: ApiKeyMetadata}) {
  const granted = grantedPermissions(apiKey);

  return (
    <div className="grid gap-x-10 gap-y-3 md:grid-cols-2">
      <dl>
        <Detail label="Created">
          {formatDateTime(apiKey.createdAt)}
          {apiKey.createdByEmail && <span className="block text-neutral-500">by {apiKey.createdByEmail}</span>}
          {apiKey.format === 'LEGACY' && (
            <span className="block text-neutral-500">The project’s key from before multiple keys</span>
          )}
        </Detail>
        <Detail label="Last used">
          {apiKey.lastUsedAt ? (
            <>
              {formatRelativeTime(apiKey.lastUsedAt)}
              <span className="block text-neutral-500">{formatDateTime(apiKey.lastUsedAt)}</span>
            </>
          ) : (
            'Never'
          )}
        </Detail>
        {!apiKey.revokedAt && (
          <Detail label="Expires">
            {apiKey.expiresAt ? formatDateTime(apiKey.expiresAt) : 'Never'}
            {apiKey.replacedById && (
              <span className="block text-neutral-500">
                Rolled{replacement ? ` into ${replacement.name} ${maskedKey(replacement)}` : ''}. It works until then.
              </span>
            )}
          </Detail>
        )}
        {apiKey.revokedAt && (
          <Detail label="Revoked">
            {formatDateTime(apiKey.revokedAt)}
            {apiKey.revokedByEmail && <span className="block text-neutral-500">by {apiKey.revokedByEmail}</span>}
            {apiKey.revokeReason && <span className="mt-1 block text-neutral-700">“{apiKey.revokeReason}”</span>}
          </Detail>
        )}
      </dl>

      <dl>
        <Detail label="Permissions">
          {apiKey.fullAccess ? (
            'Full access to everything the API can do'
          ) : (
            <>
              <ul className="grid max-w-64 gap-1">
                {granted.map(permission => (
                  <li key={permission.label} className="flex items-center justify-between gap-3">
                    {permission.label}
                    <Badge variant={permission.level === 'write' ? 'default' : 'neutral'} className="font-medium">
                      {permission.level === 'write' ? 'Write' : 'Read'}
                    </Badge>
                  </li>
                ))}
              </ul>
              <span className="mt-1.5 block text-neutral-500">No access to anything else.</span>
            </>
          )}
        </Detail>
        <Detail label="Sends from">
          {!apiKey.domainRestricted ? (
            'Any verified domain'
          ) : apiKey.domains.length === 0 ? (
            <span className="text-amber-700">None: its domains were removed, so it can’t send.</span>
          ) : (
            <ul>
              {apiKey.domains.map(domain => (
                <li key={domain.id}>{domain.domain}</li>
              ))}
            </ul>
          )}
        </Detail>
      </dl>
    </div>
  );
}

function KeyRow({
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
  const detailsId = `api-key-${apiKey.id}`;

  return (
    <>
      <TableRow
        onClick={onToggle}
        data-state={expanded ? 'selected' : undefined}
        className={cn('cursor-pointer', expanded && 'border-b-0 bg-neutral-50 data-[state=selected]:bg-neutral-50')}
      >
        <TableCell className="py-3 pl-6">
          {/* The real control for keyboard and screen readers; the row click is a shortcut for the mouse. */}
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={detailsId}
            onClick={event => {
              event.stopPropagation();
              onToggle();
            }}
            className="-m-1 flex min-w-0 items-start gap-2 rounded-md p-1 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <ChevronRight
              aria-hidden
              className={cn(
                'mt-0.5 h-4 w-4 shrink-0 text-neutral-400 transition-transform duration-150',
                expanded && 'rotate-90',
              )}
            />
            <span className="min-w-0">
              <span className={cn('block truncate font-medium', inactive ? 'text-neutral-500' : 'text-neutral-900')}>
                {apiKey.name}
              </span>
              <code className="mt-0.5 block font-mono text-xs text-neutral-500">{maskedKey(apiKey)}</code>
              <span className="mt-1 block text-xs text-neutral-500 sm:hidden">
                {accessSummary(apiKey)} · {domainsSummary(apiKey)}
              </span>
            </span>
          </button>
        </TableCell>
        <TableCell className="hidden py-3 sm:table-cell">
          <span className="block truncate text-neutral-900">{accessSummary(apiKey)}</span>
          <span className="mt-0.5 block truncate text-xs text-neutral-500">{domainsSummary(apiKey)}</span>
        </TableCell>
        <TableCell className="hidden py-3 text-neutral-700 sm:table-cell">
          {apiKey.lastUsedAt ? (
            <span title={formatDateTime(apiKey.lastUsedAt)}>{formatRelativeTime(apiKey.lastUsedAt)}</span>
          ) : (
            <span className="text-neutral-500">Never</span>
          )}
        </TableCell>
        <TableCell className="hidden py-3 md:table-cell">
          <ExpiryCell apiKey={apiKey} />
        </TableCell>
        <TableCell className="w-12 py-3 pr-4" onClick={event => event.stopPropagation()}>
          {canManage && !inactive && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Actions for ${apiKey.name}`}>
                  <MoreHorizontal className="h-4 w-4" />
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
        </TableCell>
      </TableRow>
      {expanded && (
        <TableRow className="bg-neutral-50 hover:bg-neutral-50">
          <TableCell id={detailsId} colSpan={5} className="px-6 pt-1 pb-5 sm:pl-12">
            <KeyDetails apiKey={apiKey} replacement={replacement} />
          </TableCell>
        </TableRow>
      )}
    </>
  );
}

/** The public key: shown in full (it's meant to be public), copied with one click on the value. */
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
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 id="public-key-heading" className="text-sm font-medium text-neutral-900">
            Public key
          </h3>
          <p className="mt-0.5 text-[13px] text-neutral-500">
            Only tracks events, so it’s safe in browser and app code.
          </p>
        </div>
        {canManage && (
          <Button type="button" variant="outline" size="sm" onClick={onRoll} className="shrink-0">
            <RefreshCw />
            Roll
          </Button>
        )}
      </div>
      <button
        type="button"
        onClick={() => void copy()}
        aria-label={copied ? 'Public key copied' : `Copy public key ${project.public}`}
        className="group mt-3 flex w-full items-center gap-3 rounded-lg border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-left transition-colors hover:bg-neutral-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <code className="min-w-0 flex-1 truncate font-mono text-xs text-neutral-900">{project.public}</code>
        <span className={cn('shrink-0', copied ? 'text-green-600' : 'text-neutral-400 group-hover:text-neutral-900')}>
          <CopiedSwap
            copied={copied}
            idle={<Copy className="h-3.5 w-3.5" />}
            done={<Check className="h-3.5 w-3.5" />}
          />
        </span>
      </button>
    </section>
  );
}

/**
 * Settings → General → API keys: the project's secret keys as a table (one row per key, its
 * details opened in place) and the public key below them. Members see the same table without the
 * create button or the row menus.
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
              Secret keys call the API from your server. Each is shown once, when it’s created.
            </CardDescription>
          </div>
          {canManage && (
            <Button
              type="button"
              size="sm"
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
          <div className="mx-6 mb-4 flex items-start gap-3 rounded-lg border border-neutral-200 bg-neutral-50 px-3.5 py-3">
            <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500" aria-hidden />
            <p className="flex-1 text-[13px] leading-5 text-pretty text-neutral-600">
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
          <p className="border-t border-neutral-200 px-6 py-2.5 text-[13px] text-neutral-500">
            Revoked and expired keys no longer work. They stay here so you can see what happened to them.
          </p>
        )}

        {/* Fixed columns, so they don't shift when a row opens or the view changes. */}
        <Table className="table-fixed border-t border-neutral-200">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="h-9 pl-6 text-xs font-medium">Name</TableHead>
              <TableHead className="hidden h-9 w-[30%] text-xs font-medium sm:table-cell">Access</TableHead>
              <TableHead className="hidden h-9 w-28 text-xs font-medium sm:table-cell">Last used</TableHead>
              <TableHead className="hidden h-9 w-52 text-xs font-medium md:table-cell">
                {view === 'active' ? 'Expires' : 'Ended'}
              </TableHead>
              <TableHead className="h-9 w-12 pr-4">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading && !data ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={5} className="py-6 pl-6 text-neutral-500">
                  Loading keys…
                </TableCell>
              </TableRow>
            ) : keys.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={5} className="py-8 text-center">
                  <p className="font-medium text-neutral-900">No secret keys</p>
                  <p className="mt-1 text-[13px] text-neutral-500">
                    {canManage
                      ? 'Create one to send email and manage contacts from your server.'
                      : 'An admin of this project can create one.'}
                  </p>
                </TableCell>
              </TableRow>
            ) : (
              keys.map(key => (
                <KeyRow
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
              ))
            )}
          </TableBody>
        </Table>

        {showViewSwitch && (
          <div className="border-t border-neutral-200 px-6 py-2.5">
            <button
              type="button"
              onClick={() => {
                setView(view === 'active' ? 'revoked' : 'active');
                setExpanded(null);
              }}
              className="-mx-1 rounded px-1 text-[13px] font-medium text-neutral-500 transition-colors hover:text-neutral-900 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {view === 'active'
                ? `Show revoked and expired (${counts?.inactive ?? 0})`
                : `Back to active keys (${counts?.active ?? 0})`}
            </button>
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
