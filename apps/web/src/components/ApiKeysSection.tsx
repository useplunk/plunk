import {API_KEY_RESOURCES, describeApiKeyAccess, MAX_ACTIVE_API_KEYS} from '@plunk/shared';
import type {ApiKeyPermissions} from '@plunk/shared';
import type {ApiKeyList, ApiKeyMetadata, ProjectRecord} from '@plunk/types';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@plunk/ui';
import dayjs from 'dayjs';
import {Check, Copy, KeyRound, MoreHorizontal, Plus, RefreshCw, X} from 'lucide-react';
import {useEffect, useState} from 'react';
import {toast} from 'sonner';
import useSWR from 'swr';

import {usePersistentState} from '../lib/hooks/usePersistentState';
import {network} from '../lib/network';

import {ApiKeyFormDialog, lastUsedText, maskedKey, RevokeApiKeyDialog, RollApiKeyDialog} from './ApiKeyDialogs';
import {CopiedSwap} from './CopiedSwap';

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString(undefined, {day: 'numeric', month: 'short', year: 'numeric'});
}

function useCopied() {
  const [copied, setCopied] = useState(false);
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Couldn’t copy. Select the key and copy it yourself.');
    }
  };
  return {copied, copy};
}

/** Middle dots between facts, wrapping as whole facts on narrow screens. */
function Facts({items}: {items: (React.ReactNode | false | null | undefined)[]}) {
  const shown = items.filter(Boolean);
  return (
    <p className="flex flex-wrap gap-x-1.5 gap-y-0.5 text-[13px] text-neutral-500">
      {shown.map((item, index) => (
        <span key={index} className="inline-flex items-center gap-1.5">
          {item}
          {/* After the fact, not before the next, so a wrapped line never starts with a dot. */}
          {index < shown.length - 1 && (
            <span aria-hidden className="text-neutral-300">
              ·
            </span>
          )}
        </span>
      ))}
    </p>
  );
}

function expiryFact(key: ApiKeyMetadata) {
  if (key.revokedAt) return null;
  if (!key.expiresAt) return 'No expiry';
  const at = dayjs(key.expiresAt);
  if (key.replacedById) return <span className="text-amber-700">Replaced, stops working {at.fromNow()}</span>;
  if (at.diff(dayjs(), 'day') < 7) return <span className="text-amber-700">Expires {at.fromNow()}</span>;
  return `Expires ${formatDate(key.expiresAt)}`;
}

function domainsFact(key: ApiKeyMetadata) {
  if (!key.domainRestricted) return 'Any domain';
  if (key.domains.length === 1) return key.domains[0]!.domain;
  return <span title={key.domains.map(domain => domain.domain).join(', ')}>{key.domains.length} domains</span>;
}

function SecretKeyRow({
  apiKey,
  canManage,
  onEdit,
  onRoll,
  onRevoke,
}: {
  apiKey: ApiKeyMetadata;
  canManage: boolean;
  onEdit: () => void;
  onRoll: () => void;
  onRevoke: () => void;
}) {
  const inactive = Boolean(apiKey.revokedAt) || (apiKey.expiresAt !== null && new Date(apiKey.expiresAt) <= new Date());
  const permissions = apiKey.permissions as ApiKeyPermissions;
  const access = (
    <span
      title={
        apiKey.fullAccess
          ? undefined
          : API_KEY_RESOURCES.filter(resource => permissions[resource.id])
              .map(resource => `${resource.label}: ${permissions[resource.id]}`)
              .join('\n')
      }
    >
      {describeApiKeyAccess({fullAccess: apiKey.fullAccess, permissions})}
    </span>
  );

  return (
    <li className="flex items-start gap-3 px-6 py-3.5">
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <span
            className={
              inactive
                ? 'truncate text-sm font-medium text-neutral-500'
                : 'truncate text-sm font-medium text-neutral-900'
            }
          >
            {apiKey.name}
          </span>
          <code className="font-mono text-[13px] text-neutral-500">{maskedKey(apiKey)}</code>
        </p>
        <div className="mt-1 space-y-0.5">
          {apiKey.revokedAt ? (
            <>
              <Facts
                items={[
                  `Revoked ${formatDate(apiKey.revokedAt)}${apiKey.revokedByEmail ? ` by ${apiKey.revokedByEmail}` : ''}`,
                  apiKey.revokeReason && <span className="text-neutral-600">“{apiKey.revokeReason}”</span>,
                ]}
              />
              <Facts items={[`Created ${formatDate(apiKey.createdAt)}`, lastUsedText(apiKey)]} />
            </>
          ) : inactive ? (
            <Facts
              items={[
                `Expired ${formatDate(apiKey.expiresAt!)}`,
                `Created ${formatDate(apiKey.createdAt)}`,
                lastUsedText(apiKey),
              ]}
            />
          ) : (
            <>
              <Facts items={[access, domainsFact(apiKey), expiryFact(apiKey)]} />
              <Facts
                items={[
                  `Created ${formatDate(apiKey.createdAt)}${apiKey.createdByEmail ? ` by ${apiKey.createdByEmail}` : ''}`,
                  lastUsedText(apiKey),
                ]}
              />
            </>
          )}
        </div>
      </div>

      {canManage && !inactive && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="-mr-2 h-8 w-8 shrink-0"
              aria-label={`Actions for ${apiKey.name}`}
            >
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-40">
            <DropdownMenuItem onClick={onEdit}>Edit</DropdownMenuItem>
            {!apiKey.replacedById && <DropdownMenuItem onClick={onRoll}>Roll</DropdownMenuItem>}
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-red-600 focus:text-red-600" onClick={onRevoke}>
              Revoke
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </li>
  );
}

function PublicKeyRow({project, canManage, onRoll}: {project: ProjectRecord; canManage: boolean; onRoll: () => void}) {
  const {copied, copy} = useCopied();

  return (
    <li className="flex items-center gap-3 px-6 py-3.5">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-neutral-900">Public key</p>
        <code className="mt-0.5 block truncate font-mono text-[13px] text-neutral-500">{project.public}</code>
        <p className="mt-0.5 text-[13px] text-neutral-500">
          Tracks events from the browser. It can’t do anything else.
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-8 w-8"
          onClick={() => void copy(project.public)}
          aria-label={copied ? 'Copied' : 'Copy public key'}
        >
          <CopiedSwap copied={copied} idle={<Copy className="h-4 w-4" />} done={<Check className="h-4 w-4" />} />
        </Button>
        {canManage && (
          <Button type="button" variant="outline" size="sm" onClick={onRoll}>
            <RefreshCw className="h-3.5 w-3.5" />
            Roll
          </Button>
        )}
      </div>
    </li>
  );
}

/**
 * Settings → General → API keys: the public key, the project's secret keys, and the revoked ones
 * on request. Members see the same list without the create button or the row menus.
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
  const listKey = `/projects/${project.id}/api-keys?status=active`;
  const {data, mutate, isLoading} = useSWR<{data: ApiKeyList}>(listKey);
  const [showRevoked, setShowRevoked] = useState(false);
  const {data: revokedData, mutate: mutateRevoked} = useSWR<{data: ApiKeyList}>(
    showRevoked ? `/projects/${project.id}/api-keys?status=revoked` : null,
  );

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<ApiKeyMetadata | null>(null);
  const [rolling, setRolling] = useState<ApiKeyMetadata | null>(null);
  const [revoking, setRevoking] = useState<ApiKeyMetadata | null>(null);
  const [rollingPublic, setRollingPublic] = useState(false);
  // Read after mount, but the banner also waits for the key list, so a dismissed one doesn't flash.
  const [legacyBanner, setLegacyBanner] = usePersistentState(
    `plunk:api-keys:legacy-banner:${project.id}`,
    'shown',
    (value): value is 'shown' | 'dismissed' => value === 'dismissed',
  );

  // Links elsewhere (home, command palette) point at #api-keys; the section renders after the page's
  // data loads, so the browser's own jump to the hash has already missed it.
  useEffect(() => {
    if (window.location.hash === '#api-keys') {
      document.getElementById('api-keys')?.scrollIntoView({block: 'start'});
    }
  }, []);

  const refresh = () => {
    void mutate();
    if (showRevoked) void mutateRevoked();
  };

  const keys = data?.data.keys ?? [];
  const counts = data?.data.counts;
  const hasLegacy = keys.some(key => key.format === 'LEGACY');
  const atLimit = (counts?.active ?? 0) >= MAX_ACTIVE_API_KEYS;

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
              Secret keys call the API from your server. Each is shown once, when you create it.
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
              <Plus className="h-4 w-4" />
              Create API key
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="p-0">
        {canManage && hasLegacy && legacyBanner === 'shown' && (
          <div className="mx-6 mb-3 flex items-start gap-3 rounded-lg border border-neutral-200 bg-neutral-50 px-3.5 py-3">
            <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500" aria-hidden />
            <p className="flex-1 text-[13px] leading-5 text-pretty text-neutral-600">
              Secret keys are now shown only once. Your existing key keeps working as “Default”. Roll it if you need the
              value again.
            </p>
            <button
              type="button"
              aria-label="Dismiss"
              className="-m-1 rounded p-1 text-neutral-500 transition-colors hover:text-neutral-900 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              onClick={() => setLegacyBanner('dismissed')}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <ul className="divide-y divide-neutral-100 border-t border-neutral-100">
          <PublicKeyRow project={project} canManage={canManage} onRoll={() => setRollingPublic(true)} />

          {isLoading && !data ? (
            <li className="px-6 py-3.5 text-[13px] text-neutral-500">Loading keys…</li>
          ) : keys.length === 0 ? (
            <li className="px-6 py-5">
              <p className="text-sm font-medium text-neutral-900">No secret keys</p>
              <p className="mt-0.5 text-[13px] text-neutral-500">
                {canManage
                  ? 'Create one to send email and manage contacts from your server.'
                  : 'An admin of this project can create one.'}
              </p>
            </li>
          ) : (
            keys.map(key => (
              <SecretKeyRow
                key={key.id}
                apiKey={key}
                canManage={canManage}
                onEdit={() => setEditing(key)}
                onRoll={() => setRolling(key)}
                onRevoke={() => setRevoking(key)}
              />
            ))
          )}

          {showRevoked &&
            (revokedData?.data.keys ?? []).map(key => (
              <SecretKeyRow
                key={key.id}
                apiKey={key}
                canManage={false}
                onEdit={() => {}}
                onRoll={() => {}}
                onRevoke={() => {}}
              />
            ))}
        </ul>

        {(counts?.inactive ?? 0) > 0 && (
          <div className="border-t border-neutral-100 px-6 py-2.5">
            <Button
              type="button"
              variant="link"
              size="sm"
              className="h-7 px-0 text-[13px] text-neutral-500 hover:text-neutral-900"
              aria-expanded={showRevoked}
              onClick={() => setShowRevoked(value => !value)}
            >
              {showRevoked ? 'Hide revoked and expired' : `Show revoked and expired (${counts!.inactive})`}
            </Button>
          </div>
        )}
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
        description="The current public key stops working now. Update it everywhere you track events from the browser."
        icon={RefreshCw}
        confirmText="Roll public key"
        loadingText="Rolling…"
      />
    </Card>
  );
}
