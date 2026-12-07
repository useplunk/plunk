import type {ApiKeyLevel, ApiKeyPermissions, ApiKeyResource, ApiKeyRollWindow, ApiKeySchemas} from '@plunk/shared';
import {API_KEY_RESOURCES} from '@plunk/shared';
import type {ApiKeyMetadata, ApiKeyWithSecret} from '@plunk/types';
import {
  Button,
  Checkbox,
  cn,
  Dialog,
  DialogContent,
  IconSpinner,
  Input,
  Label,
  RadioGroup,
  RadioGroupItem,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@plunk/ui';
import {Ban, Check, Copy, KeyRound, RefreshCw} from 'lucide-react';
import Link from 'next/link';
import type {ReactNode} from 'react';
import {useEffect, useId, useState} from 'react';
import {toast} from 'sonner';

import {formatRelativeTime} from '../lib/dateUtils';
import {useDomains} from '../lib/hooks/useDomains';
import {network} from '../lib/network';

import {AccountDialogShell, accountDialogClass, accountFieldClass} from './AccountSection';
import {CopiedSwap} from './CopiedSwap';
import {FieldMessage} from './FieldMessage';
import {Segmented} from './Segmented';
import {isStepUpCancelled, useStepUp} from './StepUpDialog';

/** How a stored key is shown: its prefix and last four characters, never more. */
export function maskedKey(key: Pick<ApiKeyMetadata, 'format' | 'lastFour'>): string {
  return `${key.format === 'V1' ? 'sk_plunk_' : 'sk_'}…${key.lastFour}`;
}

export function lastUsedText(key: Pick<ApiKeyMetadata, 'lastUsedAt'>): string {
  return key.lastUsedAt ? `Last used ${formatRelativeTime(key.lastUsedAt)}` : 'Never used';
}

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

/** The one time a key is shown: the value, a copy button, and an acknowledgement before closing. */
function KeyRevealStep({
  apiKey,
  title,
  description,
  onDone,
}: {
  apiKey: ApiKeyWithSecret;
  title: string;
  description: ReactNode;
  onDone: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const checkboxId = useId();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(apiKey.key);
      setCopied(true);
      setSaved(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Couldn’t copy. Select the key and copy it yourself.');
    }
  };

  return (
    <AccountDialogShell
      icon={KeyRound}
      title={title}
      description={description}
      footer={
        <Button type="button" onClick={onDone} disabled={!saved} className="w-full sm:w-auto">
          Done
        </Button>
      }
    >
      <div className="overflow-hidden rounded-lg border border-neutral-200">
        <p className="bg-neutral-50 px-4 py-3 font-mono text-[13px] leading-5 break-all text-neutral-900 select-all">
          {apiKey.key}
        </p>
        <div className="flex border-t border-neutral-200 bg-white">
          {/* Focus lands here when the key appears: copying it is the only thing left to do. */}
          <button
            type="button"
            autoFocus
            onClick={() => void copy()}
            className="flex flex-1 items-center justify-center gap-2 py-2.5 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-100 hover:text-neutral-900 focus-visible:bg-neutral-50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
          >
            <CopiedSwap copied={copied} idle={<Copy className="h-4 w-4" />} done={<Check className="h-4 w-4" />} />
            {copied ? 'Copied' : 'Copy key'}
          </button>
        </div>
      </div>

      <div className="mt-5 flex items-start gap-3">
        <Checkbox
          id={checkboxId}
          checked={saved}
          onCheckedChange={value => setSaved(value === true)}
          className="mt-0.5"
        />
        <Label htmlFor={checkboxId} className="text-sm leading-snug font-normal text-neutral-700">
          I’ve stored this key somewhere safe
        </Label>
      </div>
    </AccountDialogShell>
  );
}

type Access = 'full' | 'custom';
type DomainScope = 'all' | 'some';
type Expiry = 'never' | '30d' | '90d' | '1y' | 'custom';

const EXPIRY_OPTIONS: {value: Expiry; label: string}[] = [
  {value: 'never', label: 'Never'},
  {value: '30d', label: 'In 30 days'},
  {value: '90d', label: 'In 90 days'},
  {value: '1y', label: 'In 1 year'},
  {value: 'custom', label: 'On a date…'},
];

const DAY_MS = 24 * 60 * 60 * 1000;

function expiryDate(expiry: Expiry, customDate: string): Date | null {
  switch (expiry) {
    case 'never':
      return null;
    case '30d':
      return new Date(Date.now() + 30 * DAY_MS);
    case '90d':
      return new Date(Date.now() + 90 * DAY_MS);
    case '1y':
      return new Date(Date.now() + 365 * DAY_MS);
    case 'custom':
      // End of the chosen day, in the browser's time zone
      return customDate ? new Date(`${customDate}T23:59:59`) : null;
  }
}

type PermissionChoice = ApiKeyLevel | 'none';

const LEVEL_LABEL: Record<PermissionChoice, string> = {none: 'None', read: 'Read', write: 'Write'};

function PermissionsField({
  value,
  onChange,
  invalid,
}: {
  value: ApiKeyPermissions;
  onChange: (next: ApiKeyPermissions) => void;
  invalid: boolean;
}) {
  const set = (resource: ApiKeyResource, level: PermissionChoice) => {
    const next = {...value};
    if (level === 'none') delete next[resource];
    else next[resource] = level;
    onChange(next);
  };

  return (
    <ul
      className={cn('divide-y divide-neutral-100 rounded-lg border', invalid ? 'border-red-500' : 'border-neutral-200')}
    >
      {API_KEY_RESOURCES.map(resource => (
        <li key={resource.id} className="flex items-center justify-between gap-3 py-1.5 pr-1.5 pl-3">
          <span className="text-sm text-neutral-700">{resource.label}</span>
          {/* Fixed width, left-aligned: None and Read line up on rows that have no Write. */}
          <div className="flex w-[8.75rem] justify-start">
            <Segmented<PermissionChoice>
              label={`${resource.label} access`}
              quietValue="none"
              value={value[resource.id] ?? 'none'}
              options={(['none', ...resource.levels] as PermissionChoice[]).map(level => ({
                value: level,
                label: LEVEL_LABEL[level],
              }))}
              onChange={level => set(resource.id, level)}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

function ChoiceRow({value, id, label, hint}: {value: string; id: string; label: string; hint?: string}) {
  return (
    <div className="flex items-start gap-2.5">
      <RadioGroupItem value={value} id={id} className="mt-0.5" />
      <Label htmlFor={id} className="grid gap-0.5 font-normal">
        <span className="text-sm text-neutral-900">{label}</span>
        {hint && <span className="text-[13px] text-neutral-500">{hint}</span>}
      </Label>
    </div>
  );
}

/**
 * Creates a key, or edits one when `existing` is given. Editing can't change the expiry (rolling
 * does that). Creating ends on the reveal step; `onCreated` gets the key, for pages that fill it in.
 */
export function ApiKeyFormDialog({
  projectId,
  open,
  onOpenChange,
  existing,
  onSaved,
  onCreated,
}: {
  projectId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existing?: ApiKeyMetadata | null;
  onSaved: () => void;
  onCreated?: (key: ApiKeyWithSecret) => void;
}) {
  const {domains} = useDomains(open ? projectId : undefined);
  const verifiedDomains = (domains ?? []).filter(domain => domain.verified);
  const {run, prompt} = useStepUp();
  const editing = Boolean(existing);

  const [name, setName] = useState('');
  const [access, setAccess] = useState<Access>('full');
  const [permissions, setPermissions] = useState<ApiKeyPermissions>({});
  const [domainScope, setDomainScope] = useState<DomainScope>('all');
  const [domainIds, setDomainIds] = useState<string[]>([]);
  const [expiry, setExpiry] = useState<Expiry>('never');
  const [customDate, setCustomDate] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<ApiKeyWithSecret | null>(null);
  const ids = {
    name: useId(),
    full: useId(),
    custom: useId(),
    all: useId(),
    some: useId(),
    expiry: useId(),
    date: useId(),
  };

  // Start from the key being edited, or from a blank form; closing throws away a shown key.
  useEffect(() => {
    if (!open) {
      setCreated(null);
      return;
    }
    setName(existing?.name ?? '');
    setAccess(existing && !existing.fullAccess ? 'custom' : 'full');
    setPermissions((existing?.permissions as ApiKeyPermissions | undefined) ?? {});
    setDomainScope(existing?.domainRestricted ? 'some' : 'all');
    setDomainIds(existing?.domains.map(domain => domain.id) ?? []);
    setExpiry('never');
    setCustomDate('');
    setShowErrors(false);
    setServerError(null);
  }, [open, existing]);

  const chosenExpiry = editing ? null : expiryDate(expiry, customDate);
  const errors = {
    name: name.trim() ? null : 'Give the key a name, like “Production server”.',
    permissions:
      access === 'custom' && Object.keys(permissions).length === 0 ? 'Choose at least one permission.' : null,
    domains: domainScope === 'some' && domainIds.length === 0 ? 'Choose at least one domain.' : null,
    expiry:
      !editing && expiry === 'custom' && (!chosenExpiry || chosenExpiry.getTime() <= Date.now())
        ? 'Pick a date after today.'
        : null,
  };
  const valid = !Object.values(errors).some(Boolean);

  const submit = async () => {
    setShowErrors(true);
    if (!valid || submitting) return;

    const scope = {
      name: name.trim(),
      fullAccess: access === 'full',
      permissions: access === 'custom' ? permissions : {},
      domainIds: domainScope === 'some' ? domainIds : null,
    };

    setSubmitting(true);
    setServerError(null);
    try {
      if (existing) {
        await run(() =>
          network.fetch<unknown, typeof ApiKeySchemas.update>(
            'PATCH',
            `/projects/${projectId}/api-keys/${existing.id}`,
            scope,
          ),
        );
        toast.success('Key updated');
        onSaved();
        onOpenChange(false);
      } else {
        const response = await run(() =>
          network.fetch<{data: ApiKeyWithSecret}, typeof ApiKeySchemas.create>(
            'POST',
            `/projects/${projectId}/api-keys`,
            {
              ...scope,
              expiresAt: chosenExpiry,
            },
          ),
        );
        setCreated(response.data);
        onSaved();
        onCreated?.(response.data);
      }
    } catch (error) {
      if (!isStepUpCancelled(error)) setServerError(errorText(error, 'Couldn’t save the key. Try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        // The key can't be shown again, so the reveal only closes through "Done".
        if (!next && (created || submitting)) return;
        onOpenChange(next);
      }}
    >
      <DialogContent showCloseButton={false} className={cn(accountDialogClass, 'sm:max-w-lg')}>
        {created ? (
          <KeyRevealStep
            apiKey={created}
            title="Copy your new key"
            description="You won’t be able to see this key again. Put it in your server’s environment variables or secret manager."
            onDone={() => onOpenChange(false)}
          />
        ) : (
          <AccountDialogShell
            icon={KeyRound}
            title={editing ? `Edit ${existing!.name}` : 'Create API key'}
            description={
              editing
                ? 'Changes apply to the key straight away. To change when it expires, roll it.'
                : 'A secret key calls the API from your server. Give each app or service its own key.'
            }
            onSubmit={() => void submit()}
            footer={
              <>
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting && <IconSpinner size="sm" className="border-white/30 border-t-white" />}
                  {editing ? (submitting ? 'Saving…' : 'Save changes') : submitting ? 'Creating…' : 'Create key'}
                </Button>
              </>
            }
          >
            <div className="grid gap-4">
              <div className="space-y-1.5">
                <Label htmlFor={ids.name}>Name</Label>
                <Input
                  id={ids.name}
                  value={name}
                  maxLength={64}
                  autoFocus
                  autoComplete="off"
                  placeholder="Production server"
                  onChange={event => setName(event.target.value)}
                  aria-invalid={showErrors && errors.name !== null}
                  className={accountFieldClass}
                />
                <FieldMessage error={showErrors ? errors.name : null} />
              </div>

              <fieldset className="space-y-2.5">
                <legend className="mb-2.5 text-sm font-medium text-neutral-900">Access</legend>
                <RadioGroup value={access} onValueChange={value => setAccess(value as Access)} className="gap-2.5">
                  <ChoiceRow
                    value="full"
                    id={ids.full}
                    label="Full access"
                    hint="Everything the API can do in this project."
                  />
                  <ChoiceRow value="custom" id={ids.custom} label="Custom" hint="Only what you choose below." />
                </RadioGroup>
                {access === 'custom' && (
                  <div className="pt-1">
                    <PermissionsField
                      value={permissions}
                      onChange={next => setPermissions(next)}
                      invalid={showErrors && errors.permissions !== null}
                    />
                    <FieldMessage
                      error={showErrors ? errors.permissions : null}
                      hint="Write includes read."
                      className="mt-1.5"
                    />
                  </div>
                )}
              </fieldset>

              <fieldset className="space-y-2.5">
                <legend className="mb-2.5 text-sm font-medium text-neutral-900">Sending domains</legend>
                <RadioGroup
                  value={domainScope}
                  onValueChange={value => setDomainScope(value as DomainScope)}
                  className="gap-2.5"
                >
                  <ChoiceRow value="all" id={ids.all} label="Any verified domain" />
                  <ChoiceRow
                    value="some"
                    id={ids.some}
                    label="Only these domains"
                    hint="Emails, campaigns, templates and workflows can only use senders on these domains."
                  />
                </RadioGroup>
                {domainScope === 'some' && (
                  <div className="pt-1">
                    {verifiedDomains.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-neutral-200 px-3 py-2.5 text-[13px] text-neutral-500">
                        No verified domains yet.{' '}
                        <Link
                          href="/settings?tab=domains"
                          className="font-medium text-neutral-900 underline underline-offset-2"
                        >
                          Add one
                        </Link>{' '}
                        first.
                      </p>
                    ) : (
                      <ul
                        className={cn(
                          'max-h-48 divide-y divide-neutral-100 overflow-y-auto rounded-lg border',
                          showErrors && errors.domains ? 'border-red-500' : 'border-neutral-200',
                        )}
                      >
                        {verifiedDomains.map(domain => {
                          const checked = domainIds.includes(domain.id);
                          return (
                            <li key={domain.id}>
                              <label className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm text-neutral-800">
                                <Checkbox
                                  checked={checked}
                                  onCheckedChange={value =>
                                    setDomainIds(current =>
                                      value === true ? [...current, domain.id] : current.filter(id => id !== domain.id),
                                    )
                                  }
                                />
                                {domain.domain}
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    <FieldMessage error={showErrors ? errors.domains : null} className="mt-1.5" />
                  </div>
                )}
              </fieldset>

              {!editing && (
                <div className="space-y-1.5">
                  <Label htmlFor={ids.expiry}>Expires</Label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Select value={expiry} onValueChange={value => setExpiry(value as Expiry)}>
                      <SelectTrigger id={ids.expiry} className="sm:w-44">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {EXPIRY_OPTIONS.map(option => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {expiry === 'custom' && (
                      <Input
                        id={ids.date}
                        type="date"
                        aria-label="Expiry date"
                        value={customDate}
                        onChange={event => setCustomDate(event.target.value)}
                        aria-invalid={showErrors && errors.expiry !== null}
                        className={cn(accountFieldClass, 'sm:w-44')}
                      />
                    )}
                  </div>
                  <FieldMessage error={showErrors ? errors.expiry : serverError} />
                </div>
              )}
              {editing && serverError && <FieldMessage error={serverError} />}
            </div>
          </AccountDialogShell>
        )}
      </DialogContent>
      {prompt}
    </Dialog>
  );
}

const ROLL_OPTIONS: {value: ApiKeyRollWindow; label: string; phrase: string}[] = [
  {value: 'now', label: 'Immediately', phrase: 'has stopped working'},
  {value: '1h', label: 'In 1 hour', phrase: 'stops working in 1 hour'},
  {value: '24h', label: 'In 24 hours', phrase: 'stops working in 24 hours'},
  {value: '7d', label: 'In 7 days', phrase: 'stops working in 7 days'},
];

/**
 * Replaces a key with a new one that has the same name, access and domains. The old key keeps
 * working for the chosen window, so the new one can be deployed first.
 */
export function RollApiKeyDialog({
  projectId,
  apiKey,
  onClose,
  onRolled,
}: {
  projectId: string;
  apiKey: ApiKeyMetadata | null;
  onClose: () => void;
  onRolled: () => void;
}) {
  const {run, prompt} = useStepUp();
  const [overlap, setOverlap] = useState<ApiKeyRollWindow>('24h');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rolled, setRolled] = useState<ApiKeyWithSecret | null>(null);
  // Keep the last key while the dialog animates out, so its copy doesn't vanish mid-fade.
  const [shown, setShown] = useState<ApiKeyMetadata | null>(apiKey);
  const groupId = useId();

  useEffect(() => {
    if (apiKey) {
      setShown(apiKey);
    } else {
      setOverlap('24h');
      setError(null);
      setRolled(null);
    }
  }, [apiKey]);

  const submit = async () => {
    if (!shown || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const response = await run(() =>
        network.fetch<{data: {key: ApiKeyWithSecret}}, typeof ApiKeySchemas.roll>(
          'POST',
          `/projects/${projectId}/api-keys/${shown.id}/roll`,
          {oldKeyExpiresIn: overlap},
        ),
      );
      setRolled(response.data.key);
      onRolled();
    } catch (err) {
      if (!isStepUpCancelled(err)) setError(errorText(err, 'Couldn’t roll the key. Try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  const phrase = ROLL_OPTIONS.find(option => option.value === overlap)!.phrase;

  return (
    <Dialog
      open={apiKey !== null}
      onOpenChange={next => {
        if (!next && (rolled || submitting)) return;
        if (!next) onClose();
      }}
    >
      <DialogContent showCloseButton={false} className={accountDialogClass}>
        {rolled ? (
          <KeyRevealStep
            apiKey={rolled}
            title="Copy the new key"
            description={`The old key ${phrase}. You won’t be able to see this key again.`}
            onDone={onClose}
          />
        ) : (
          <AccountDialogShell
            icon={RefreshCw}
            title={`Roll ${shown?.name ?? 'key'}?`}
            description={
              <>You get a new key with the same access and domains. {shown ? `${lastUsedText(shown)}.` : ''}</>
            }
            onSubmit={() => void submit()}
            footer={
              <>
                <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting && <IconSpinner size="sm" className="border-white/30 border-t-white" />}
                  {submitting ? 'Rolling…' : 'Roll key'}
                </Button>
              </>
            }
          >
            <fieldset>
              <legend className="mb-2.5 text-sm font-medium text-neutral-900">The old key stops working</legend>
              <RadioGroup
                value={overlap}
                onValueChange={value => setOverlap(value as ApiKeyRollWindow)}
                className="gap-2.5"
              >
                {ROLL_OPTIONS.map(option => (
                  <ChoiceRow
                    key={option.value}
                    value={option.value}
                    id={`${groupId}-${option.value}`}
                    label={option.label}
                    hint={option.value === 'now' ? 'Anything still using it fails right away.' : undefined}
                  />
                ))}
              </RadioGroup>
              <FieldMessage error={error} className="mt-3" />
            </fieldset>
          </AccountDialogShell>
        )}
      </DialogContent>
      {prompt}
    </Dialog>
  );
}

/** Revokes a key at once, with an optional reason that the revoked list shows later. */
export function RevokeApiKeyDialog({
  projectId,
  apiKey,
  onClose,
  onRevoked,
}: {
  projectId: string;
  apiKey: ApiKeyMetadata | null;
  onClose: () => void;
  onRevoked: () => void;
}) {
  const {run, prompt} = useStepUp();
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState<ApiKeyMetadata | null>(apiKey);
  const reasonId = useId();

  useEffect(() => {
    if (apiKey) {
      setShown(apiKey);
    } else {
      setReason('');
      setError(null);
    }
  }, [apiKey]);

  const submit = async () => {
    if (!shown || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await run(() =>
        network.fetch<unknown, typeof ApiKeySchemas.revoke>(
          'POST',
          `/projects/${projectId}/api-keys/${shown.id}/revoke`,
          {
            reason: reason.trim() || undefined,
          },
        ),
      );
      toast.success(`${shown.name} revoked`);
      onRevoked();
      onClose();
    } catch (err) {
      if (!isStepUpCancelled(err)) setError(errorText(err, 'Couldn’t revoke the key. Try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={apiKey !== null}
      onOpenChange={next => {
        if (!next && !submitting) onClose();
      }}
    >
      <DialogContent showCloseButton={false} className={accountDialogClass}>
        <AccountDialogShell
          icon={Ban}
          tone="destructive"
          title={`Revoke ${shown?.name ?? 'key'}?`}
          description={
            shown?.lastUsedAt
              ? `${lastUsedText(shown)}. Anything using this key stops working now. This can’t be undone.`
              : 'This key has never been used. It stops working now, and this can’t be undone.'
          }
          onSubmit={() => void submit()}
          footer={
            <>
              <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={submitting}>
                {submitting && <IconSpinner size="sm" className="border-white/30 border-t-white" />}
                {submitting ? 'Revoking…' : 'Revoke key'}
              </Button>
            </>
          }
        >
          <div className="space-y-1.5">
            <Label htmlFor={reasonId}>
              Reason <span className="font-normal text-neutral-500">(optional)</span>
            </Label>
            <Input
              id={reasonId}
              value={reason}
              maxLength={200}
              autoComplete="off"
              placeholder="Leaked in a public repository"
              onChange={event => setReason(event.target.value)}
            />
            <FieldMessage error={error} hint="Shown with the key in the revoked list." />
          </div>
        </AccountDialogShell>
      </DialogContent>
      {prompt}
    </Dialog>
  );
}
