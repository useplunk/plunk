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
  Label,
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

const viewLinkClass =
  'rounded text-sm text-neutral-500 underline-offset-4 transition-colors hover:text-neutral-900 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none';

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
function endsSoon(key: ApiKeyMetadata): boolean {
  return Boolean(key.replacedById) || dayjs(key.expiresAt).diff(dayjs(), 'day') < 7;
}

/** A badge only for a key that was ended or replaced; the Expires column covers the dates. */
function StatusBadge({apiKey}: {apiKey: ApiKeyMetadata}) {
  if (apiKey.revokedAt) return <Badge variant="destructive">Revoked</Badge>;
  if (!apiKey.expiresAt) return null;
  if (isExpired(apiKey)) return <Badge>Expired</Badge>;
  if (apiKey.replacedById) return <Badge variant="warning">Rolled</Badge>;
  if (endsSoon(apiKey)) {
    // Below md there's no Expires column to show it.
    return (
      <Badge variant="warning" className="md:hidden">
        Expires {dayjs(apiKey.expiresAt).fromNow()}
      </Badge>
    );
  }
  return null;
}

/** The Expires column, or "Ended" in the revoked view: amber when the key stops within a week. */
function ExpiryText({apiKey}: {apiKey: ApiKeyMetadata}) {
  if (apiKey.revokedAt) return <span title={formatDateTime(apiKey.revokedAt)}>{formatDate(apiKey.revokedAt)}</span>;
  if (!apiKey.expiresAt) return <span className="text-neutral-400">Never</span>;
  if (isExpired(apiKey) || !endsSoon(apiKey)) {
    return <span title={formatDateTime(apiKey.expiresAt)}>{formatDate(apiKey.expiresAt)}</span>;
  }
  return (
    <span className="text-amber-700" title={formatDateTime(apiKey.expiresAt)}>
      {dayjs(apiKey.expiresAt).fromNow()}
    </span>
  );
}

// One template for the header and every row, so the columns line up down the list.
const ROW_GRID = 'sm:grid-cols-[minmax(0,1fr)_11rem_7rem_1rem] md:grid-cols-[minmax(0,1fr)_11rem_7rem_7rem_1rem]';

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

function LastUsed({apiKey}: {apiKey: ApiKeyMetadata}) {
  return apiKey.lastUsedAt ? (
    <span title={formatDateTime(apiKey.lastUsedAt)}>{formatRelativeTime(apiKey.lastUsedAt)}</span>
  ) : (
    <span className="text-neutral-400">Never</span>
  );
}

function PanelSection({title, children}: {title: string; children: ReactNode}) {
  return (
    <section className="min-w-0">
      <h4 className="mb-3 text-xs font-medium text-neutral-500">{title}</h4>
      {children}
    </section>
  );
}

/** Every resource, so what the key can't touch is as visible as what it can. */
function PermissionGrid({apiKey, editable}: {apiKey: ApiKeyMetadata; editable: boolean}) {
  if (apiKey.fullAccess) {
    return (
      <div className="rounded-lg border border-neutral-200 bg-white px-4 py-3 text-sm">
        <p className="font-medium text-neutral-900">Full access</p>
        <p className="mt-0.5 text-neutral-500">
          Reads and changes everything the API offers in this project.
          {editable && ' Edit it to limit what it can do.'}
        </p>
      </div>
    );
  }

  const permissions = apiKey.permissions as ApiKeyPermissions;
  return (
    <ul className="grid gap-x-6 rounded-lg border border-neutral-200 bg-white px-4 py-2 text-sm sm:grid-cols-2">
      {API_KEY_RESOURCES.map(resource => {
        const level = permissions[resource.id];
        return (
          <li key={resource.id} className="flex items-center justify-between gap-3 py-1.5">
            <span className={level ? 'text-neutral-900' : 'text-neutral-400'}>{resource.label}</span>
            <span
              className={cn(
                'text-xs',
                level === 'write' && 'font-medium text-neutral-900',
                level === 'read' && 'text-neutral-600',
                !level && 'text-neutral-400',
              )}
            >
              {level === 'write' ? 'Read and write' : level === 'read' ? 'Read only' : 'No access'}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

interface TimelineEvent {
  title: string;
  at?: string | null;
  detail?: ReactNode;
  tone?: 'default' | 'warning' | 'danger' | 'muted';
}

function Timeline({events}: {events: TimelineEvent[]}) {
  return (
    <ol>
      {events.map((event, index) => (
        <li key={event.title} className="grid grid-cols-[0.75rem_minmax(0,1fr)] gap-x-3">
          <div className="flex flex-col items-center">
            <span
              className={cn(
                'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                event.tone === 'warning' && 'bg-amber-500',
                event.tone === 'danger' && 'bg-red-500',
                event.tone === 'muted' && 'border border-neutral-300 bg-white',
                (!event.tone || event.tone === 'default') && 'bg-neutral-400',
              )}
            />
            {index < events.length - 1 && <span aria-hidden className="mt-1 w-px flex-1 bg-neutral-200" />}
          </div>
          <div className={cn('min-w-0 text-sm', index < events.length - 1 && 'pb-3')}>
            <p className={event.tone === 'muted' ? 'text-neutral-500' : 'text-neutral-900'}>
              {event.title}
              {event.at && <span className="text-neutral-500"> · {formatDateTime(event.at)}</span>}
            </p>
            {event.detail && <p className="mt-0.5 text-neutral-500">{event.detail}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

function historyOf(apiKey: ApiKeyMetadata, replacement?: ApiKeyMetadata): TimelineEvent[] {
  const events: TimelineEvent[] = [
    {
      title: 'Created',
      at: apiKey.createdAt,
      detail:
        apiKey.format === 'LEGACY'
          ? 'The project’s key from before multiple keys'
          : apiKey.createdByEmail
            ? `By ${apiKey.createdByEmail}`
            : undefined,
    },
    apiKey.lastUsedAt
      ? {title: `Last used ${formatRelativeTime(apiKey.lastUsedAt)}`, at: apiKey.lastUsedAt}
      : {title: 'Not used yet', tone: 'muted'},
  ];

  if (apiKey.revokedAt) {
    events.push({
      title: 'Revoked',
      at: apiKey.revokedAt,
      tone: 'danger',
      detail: [
        apiKey.revokedByEmail && `By ${apiKey.revokedByEmail}`,
        apiKey.revokeReason && `“${apiKey.revokeReason}”`,
      ]
        .filter(Boolean)
        .join(' · '),
    });
  } else if (apiKey.replacedById && apiKey.expiresAt) {
    events.push({
      title: isExpired(apiKey) ? 'Stopped working' : 'Stops working',
      at: apiKey.expiresAt,
      tone: 'warning',
      detail: `Rolled${replacement ? ` into ${maskedKey(replacement)}` : ''}. Both keys work until then.`,
    });
  } else if (apiKey.expiresAt) {
    events.push({
      title: isExpired(apiKey) ? 'Expired' : 'Expires',
      at: apiKey.expiresAt,
      tone: endsSoon(apiKey) || isExpired(apiKey) ? 'warning' : 'muted',
    });
  } else {
    events.push({title: 'Never expires', tone: 'muted'});
  }
  return events;
}

/** Opened from a row: what the key can do, where it sends from, what happened to it, and what to do next. */
function KeyDetails({
  apiKey,
  replacement,
  actions,
}: {
  apiKey: ApiKeyMetadata;
  replacement?: ApiKeyMetadata;
  actions?: {onEdit: () => void; onRoll: () => void; onRevoke: () => void};
}) {
  return (
    <div className="space-y-6">
      <div className="grid gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <PanelSection title="Permissions">
          <PermissionGrid apiKey={apiKey} editable={actions !== undefined} />
        </PanelSection>
        <div className="space-y-6">
          <PanelSection title="Sends from">
            {!apiKey.domainRestricted ? (
              <p className="text-sm text-neutral-900">
                Any verified domain <span className="text-neutral-500">in this project</span>
              </p>
            ) : apiKey.domains.length === 0 ? (
              <p className="text-sm text-amber-700">
                No domains left: they were removed, so it can’t send. Edit it to pick new ones.
              </p>
            ) : (
              <ul className="flex flex-wrap gap-1.5">
                {apiKey.domains.map(domain => (
                  <li
                    key={domain.id}
                    className="rounded-md border border-neutral-200 bg-white px-2 py-0.5 text-sm text-neutral-900"
                  >
                    {domain.domain}
                  </li>
                ))}
              </ul>
            )}
          </PanelSection>
          <PanelSection title="History">
            <Timeline events={historyOf(apiKey, replacement)} />
          </PanelSection>
        </div>
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-2 border-t border-neutral-200 pt-4">
          <Button type="button" variant="outline" size="sm" className="bg-white" onClick={actions.onEdit}>
            Edit access
          </Button>
          {!apiKey.replacedById && (
            <Button type="button" variant="outline" size="sm" className="bg-white" onClick={actions.onRoll}>
              Roll key
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="ml-auto text-red-600 hover:bg-red-50 hover:text-red-700"
            onClick={actions.onRevoke}
          >
            Revoke key
          </Button>
        </div>
      )}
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
  const detailsId = `api-key-details-${apiKey.id}`;

  return (
    <li>
      <div className="flex items-center gap-2 pr-2 transition-colors hover:bg-neutral-50">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={detailsId}
          onClick={onToggle}
          className={cn(
            'grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_1rem] items-center gap-x-4 rounded-lg py-3.5 pl-4 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
            ROW_GRID,
          )}
        >
          <span className="min-w-0">
            <span className="flex min-w-0 items-center gap-2">
              <span className={cn('truncate text-sm font-medium', inactive ? 'text-neutral-500' : 'text-neutral-900')}>
                {apiKey.name}
              </span>
              <StatusBadge apiKey={apiKey} />
            </span>
            <code className="mt-0.5 block font-mono text-xs text-neutral-500">{maskedKey(apiKey)}</code>
            {/* Phones have no room for the columns, so their facts go under the key instead. */}
            <span className="mt-1 block text-sm text-neutral-500 sm:hidden">
              {accessSummary(apiKey)} · <LastUsed apiKey={apiKey} />
            </span>
          </span>
          <span className="hidden min-w-0 sm:block">
            <span className="block truncate text-sm text-neutral-900">{accessSummary(apiKey)}</span>
            <span
              className={cn(
                'mt-0.5 block truncate text-xs',
                apiKey.domainRestricted && apiKey.domains.length === 0 ? 'text-amber-700' : 'text-neutral-500',
              )}
            >
              {domainsSummary(apiKey)}
            </span>
          </span>
          <span className="hidden text-sm text-neutral-700 sm:block">
            <LastUsed apiKey={apiKey} />
          </span>
          <span className="hidden text-sm text-neutral-700 md:block">
            <ExpiryText apiKey={apiKey} />
          </span>
          <ChevronDown
            aria-hidden
            className={cn('h-4 w-4 text-neutral-400 transition-transform duration-150', expanded && 'rotate-180')}
          />
        </button>
        {canManage && !inactive ? (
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
        ) : (
          // Keeps the chevrons in one column whether or not a row has a menu.
          <span aria-hidden className="w-8 shrink-0" />
        )}
      </div>

      {expanded && (
        <div id={detailsId} className="border-t border-neutral-100 bg-neutral-50/70 px-4 py-5">
          <KeyDetails
            apiKey={apiKey}
            replacement={replacement}
            actions={canManage && !inactive ? {onEdit, onRoll, onRevoke} : undefined}
          />
        </div>
      )}
    </li>
  );
}

/** The public key, laid out like a form field: it's meant to be public, so it's shown in full. */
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
    <div className="mt-8 space-y-2">
      <Label htmlFor="public-key">Public key</Label>
      <div className="flex items-center gap-2">
        <code
          id="public-key"
          className="flex h-9 min-w-0 flex-1 items-center rounded-md border border-neutral-200 bg-neutral-50 px-3 font-mono text-xs text-neutral-900 select-all"
        >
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
      <p className="text-[0.8rem] text-neutral-500">Only tracks events, so it’s safe to use in browser and app code.</p>
    </div>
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

  const switchView = (next: View) => {
    setView(next);
    setExpanded(null);
  };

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

      <CardContent>
        {canManage && hasLegacy && legacyNotice === 'shown' && (
          <div className="mb-4 flex items-start gap-3 rounded-lg border border-neutral-200 bg-neutral-50 px-4 py-3">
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
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <p className="text-sm font-medium text-neutral-900">Revoked and expired keys</p>
            <button type="button" className={viewLinkClass} onClick={() => switchView('active')}>
              Back to active keys
            </button>
          </div>
        )}

        {isLoading && !data ? (
          <p className="rounded-lg border border-neutral-200 px-4 py-6 text-sm text-neutral-500">Loading keys…</p>
        ) : keys.length === 0 ? (
          <EmptyState
            icon={KeyRound}
            title="No secret keys"
            className="rounded-lg border border-dashed border-neutral-200 py-10"
            description={
              canManage
                ? 'Create one to send email and manage contacts from your server.'
                : 'An admin of this project can create one.'
            }
          />
        ) : (
          <div className="overflow-hidden rounded-lg border border-neutral-200">
            <div
              aria-hidden
              className="hidden items-center gap-2 border-b border-neutral-200 bg-neutral-50 pr-2 sm:flex"
            >
              <div
                className={cn(
                  'grid flex-1 items-center gap-x-4 py-2 pl-4 text-xs font-medium text-neutral-500',
                  ROW_GRID,
                )}
              >
                <span>Key</span>
                <span>Access</span>
                <span>Last used</span>
                <span className="hidden md:block">{view === 'active' ? 'Expires' : 'Ended'}</span>
              </div>
              <span className="w-8 shrink-0" />
            </div>
            <ul className="divide-y divide-neutral-200">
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
          </div>
        )}

        {view === 'active' && showViewSwitch && (
          <button type="button" className={cn(viewLinkClass, 'mt-3')} onClick={() => switchView('revoked')}>
            Show revoked and expired keys ({counts?.inactive ?? 0})
          </button>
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
