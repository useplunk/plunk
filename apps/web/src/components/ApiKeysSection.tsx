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
import {
  Ban,
  CalendarClock,
  CalendarPlus,
  Check,
  CircleX,
  ChevronDown,
  Copy,
  Eye,
  Globe,
  KeyRound,
  MoreHorizontal,
  PenLine,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import type {LucideIcon} from 'lucide-react';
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

function Tag({children}: {children: ReactNode}) {
  return (
    <span className="inline-flex h-7 items-center rounded-md border border-neutral-200 bg-white px-2.5 text-sm text-neutral-900">
      {children}
    </span>
  );
}

/**
 * One row of the details panel. Every section shares this grid, so section names sit in one column
 * and everything they describe starts on one left edge.
 */
function DetailSection({title, children}: {title?: string; children: ReactNode}) {
  return (
    <div className="grid gap-x-6 gap-y-3 py-5 first:pt-0 last:pb-0 sm:grid-cols-[8rem_minmax(0,1fr)]">
      {title ? (
        <h4 className="text-sm font-medium text-neutral-900 sm:leading-7">{title}</h4>
      ) : (
        <span aria-hidden className="hidden sm:block" />
      )}
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** A level and its resources; fixed height so tag rows and text rows line up. */
function LevelRow({icon: Icon, label, children}: {icon: LucideIcon; label: string; children: ReactNode}) {
  return (
    <div className="grid gap-x-4 gap-y-2 sm:grid-cols-[8.5rem_minmax(0,1fr)] sm:items-center">
      <dt className="flex h-7 items-center gap-2 text-sm text-neutral-500">
        <Icon aria-hidden className="h-4 w-4 shrink-0 text-neutral-400" />
        {label}
      </dt>
      <dd className="flex min-h-7 min-w-0 flex-wrap items-center gap-1.5 text-sm text-neutral-900">{children}</dd>
    </div>
  );
}

/** Resources grouped by level, so a key's scope reads in three lines instead of ten cells. */
function Permissions({apiKey}: {apiKey: ApiKeyMetadata}) {
  if (apiKey.fullAccess) {
    return (
      <dl>
        <LevelRow icon={PenLine} label="Read and write">
          <span className="text-sm text-neutral-900">
            Everything <span className="text-neutral-500">the API offers in this project</span>
          </span>
        </LevelRow>
      </dl>
    );
  }

  const permissions = apiKey.permissions as ApiKeyPermissions;
  const byLevel = (level: 'write' | 'read' | undefined) =>
    API_KEY_RESOURCES.filter(resource => permissions[resource.id] === level).map(resource => resource.label);
  const write = byLevel('write');
  const read = byLevel('read');
  const none = byLevel(undefined);

  return (
    <dl className="space-y-2">
      {write.length > 0 && (
        <LevelRow icon={PenLine} label="Read and write">
          {write.map(label => (
            <Tag key={label}>{label}</Tag>
          ))}
        </LevelRow>
      )}
      {read.length > 0 && (
        <LevelRow icon={Eye} label="Read only">
          {read.map(label => (
            <Tag key={label}>{label}</Tag>
          ))}
        </LevelRow>
      )}
      {none.length > 0 && (
        <LevelRow icon={Ban} label="No access">
          <span className="text-sm text-neutral-500">{none.join(', ')}</span>
        </LevelRow>
      )}
    </dl>
  );
}

function Quiet({children}: {children: ReactNode}) {
  return <span className="text-neutral-500">{children}</span>;
}

/** When it was made, and how it ends: the one thing the list's columns can only hint at. */
function History({apiKey, replacement}: {apiKey: ApiKeyMetadata; replacement?: ApiKeyMetadata}) {
  let ending: ReactNode;
  if (apiKey.revokedAt) {
    ending = (
      <LevelRow icon={CircleX} label="Revoked">
        {/* One flex item, so the sentence wraps as text instead of as separate chips. */}
        <span>
          <span className="text-red-700">{formatDateTime(apiKey.revokedAt)}</span>
          {apiKey.revokedByEmail && <Quiet> by {apiKey.revokedByEmail}</Quiet>}
          {apiKey.revokeReason && <span className="block text-neutral-700">“{apiKey.revokeReason}”</span>}
        </span>
      </LevelRow>
    );
  } else if (apiKey.replacedById && apiKey.expiresAt) {
    ending = (
      <LevelRow icon={CalendarClock} label={isExpired(apiKey) ? 'Stopped working' : 'Stops working'}>
        <span>
          <span className="text-amber-700">{formatDateTime(apiKey.expiresAt)}</span>
          <Quiet> · rolled{replacement ? ` into ${maskedKey(replacement)}` : ''}, both keys work until then</Quiet>
        </span>
      </LevelRow>
    );
  } else {
    ending = (
      <LevelRow icon={CalendarClock} label={apiKey.expiresAt && isExpired(apiKey) ? 'Expired' : 'Expires'}>
        {apiKey.expiresAt ? (
          <span>
            <span className={cn(endsSoon(apiKey) && !isExpired(apiKey) && 'text-amber-700')}>
              {formatDateTime(apiKey.expiresAt)}
            </span>
            {!isExpired(apiKey) && <Quiet> · {dayjs(apiKey.expiresAt).fromNow()}</Quiet>}
          </span>
        ) : (
          'Never'
        )}
      </LevelRow>
    );
  }

  return (
    <dl className="space-y-2">
      <LevelRow icon={CalendarPlus} label="Created">
        <span>
          {formatDateTime(apiKey.createdAt)}
          {apiKey.format === 'LEGACY' ? (
            <Quiet> · before multiple keys</Quiet>
          ) : (
            apiKey.createdByEmail && <Quiet> by {apiKey.createdByEmail}</Quiet>
          )}
        </span>
      </LevelRow>
      {ending}
    </dl>
  );
}

/** Opened from a row: the key's scope, where it sends from, its history, and what you can do with it. */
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
    <div className="divide-y divide-neutral-200/70">
      <DetailSection title="Permissions">
        <Permissions apiKey={apiKey} />
      </DetailSection>

      <DetailSection title="Sending">
        <dl>
          <LevelRow icon={Globe} label="Sends from">
            {!apiKey.domainRestricted ? (
              <span>
                Any domain <Quiet>verified in this project</Quiet>
              </span>
            ) : apiKey.domains.length === 0 ? (
              <span className="text-amber-700">No domains left, so it can’t send. Edit it to pick some.</span>
            ) : (
              apiKey.domains.map(domain => <Tag key={domain.id}>{domain.domain}</Tag>)
            )}
          </LevelRow>
        </dl>
      </DetailSection>

      <DetailSection title="History">
        <History apiKey={apiKey} replacement={replacement} />
      </DetailSection>

      {actions && (
        <DetailSection>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" className="bg-white" onClick={actions.onEdit}>
              <PenLine />
              Edit access
            </Button>
            {!apiKey.replacedById && (
              <Button type="button" variant="outline" size="sm" className="bg-white" onClick={actions.onRoll}>
                <RefreshCw />
                Roll key
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="bg-white text-red-600 hover:bg-red-50 hover:text-red-700 sm:ml-auto"
              onClick={actions.onRevoke}
            >
              Revoke key
            </Button>
          </div>
        </DetailSection>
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
        <div id={detailsId} className="border-t border-neutral-100 bg-neutral-50/70 px-4 py-6">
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
