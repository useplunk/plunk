import type {
  ApiKeyLevel,
  ApiKeyPermissions,
  ApiKeyResource,
  ApiKeyRollWindow,
  ApiKeySchemas,
  ApiKeyTemplateId,
} from '@plunk/shared';
import {API_KEY_RESOURCES, API_KEY_TEMPLATES, matchApiKeyTemplate} from '@plunk/shared';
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
  SelectItemWithDescription,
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

/** A field label with an optional quiet line under it, the way every field in these dialogs starts. */
function FieldLabel({htmlFor, children}: {htmlFor: string; children: ReactNode}) {
  return (
    <Label htmlFor={htmlFor} className="mb-2 block text-sm font-medium text-neutral-900">
      {children}
    </Label>
  );
}

/**
 * The one time a key is shown. The dialog around it can't be dismissed by Esc or a click outside,
 * so the key only goes away through Done.
 */
function KeyRevealStep({
  apiKey,
  description,
  onDone,
}: {
  apiKey: ApiKeyWithSecret;
  description: ReactNode;
  onDone: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(apiKey.key);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Couldn’t copy. Select the key and copy it yourself.');
    }
  };

  return (
    <AccountDialogShell
      icon={KeyRound}
      title="Save your new key"
      description={description}
      footer={
        <Button type="button" onClick={onDone} className="w-full sm:w-auto">
          Done
        </Button>
      }
    >
      <p className="mb-2 text-sm font-medium text-neutral-900">{apiKey.name}</p>
      <div className="flex items-start gap-3 rounded-lg border border-neutral-200 bg-neutral-50 py-2 pr-2 pl-3.5">
        <code className="min-w-0 flex-1 py-1.5 font-mono text-[13px] leading-5 break-all text-neutral-900 select-all">
          {apiKey.key}
        </code>
        {/* Focus lands here when the key appears: copying it is the only thing left to do. */}
        <Button
          type="button"
          variant="outline"
          size="sm"
          autoFocus
          onClick={() => void copy()}
          className="shrink-0 bg-white"
        >
          <CopiedSwap copied={copied} idle={<Copy />} done={<Check className="text-green-600" />} />
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
    </AccountDialogShell>
  );
}

type AccessChoice = ApiKeyTemplateId | 'custom';
type DomainScope = 'all' | 'some';
type Expiry = 'never' | '30d' | '90d' | '1y' | 'custom';
type PermissionChoice = ApiKeyLevel | 'none';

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

const LEVELS: PermissionChoice[] = ['none', 'read', 'write'];
const LEVEL_LABEL: Record<PermissionChoice, string> = {none: 'None', read: 'Read', write: 'Write'};

/** Every resource at one level; read-only resources take read when the level is write. */
function permissionsAt(level: PermissionChoice): ApiKeyPermissions {
  const next: ApiKeyPermissions = {};
  if (level === 'none') return next;
  for (const resource of API_KEY_RESOURCES) {
    next[resource.id] = (resource.levels as readonly ApiKeyLevel[]).includes(level) ? level : 'read';
  }
  return next;
}

/** Resources whose write access sets or uses a sender address, so a domain limit means something. */
const SENDING_RESOURCES: readonly ApiKeyResource[] = ['emails', 'campaigns', 'templates', 'workflows'];

const ACCESS_OPTIONS: readonly {value: AccessChoice; label: string; description: string}[] = [
  ...API_KEY_TEMPLATES.map(template => ({
    value: template.id,
    label: template.label,
    description: template.description,
  })),
  {value: 'custom', label: 'Custom', description: 'Choose the access for each resource.'},
];

/**
 * One row per resource, one radio column per level: the matrix reads down a column ("what can it
 * write?") as easily as across a row. The column headings set every row at once.
 */
function PermissionsMatrix({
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

  const setAll = (level: PermissionChoice) => onChange(permissionsAt(level));

  return (
    <div
      className={cn(
        'grid grid-cols-[minmax(0,1fr)_repeat(3,3.5rem)] rounded-lg border',
        invalid ? 'border-red-500' : 'border-neutral-200',
      )}
    >
      <div className="col-span-full grid grid-cols-subgrid items-center border-b border-neutral-200 bg-neutral-50/70 py-1.5 pl-3 text-xs text-neutral-500">
        <span>Resource</span>
        {LEVELS.map(level => (
          <button
            key={level}
            type="button"
            title={`Set every resource to ${LEVEL_LABEL[level].toLowerCase()}`}
            onClick={() => setAll(level)}
            className="justify-self-center rounded px-1.5 py-0.5 transition-colors hover:bg-neutral-200/60 hover:text-neutral-900 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {LEVEL_LABEL[level]}
          </button>
        ))}
      </div>
      {API_KEY_RESOURCES.map(resource => {
        const current = value[resource.id] ?? 'none';
        return (
          <RadioGroup
            key={resource.id}
            aria-label={`${resource.label} access`}
            orientation="horizontal"
            value={current}
            onValueChange={level => set(resource.id, level as PermissionChoice)}
            className="col-span-full grid grid-cols-subgrid items-center gap-0 py-2 pl-3 not-last:border-b not-last:border-neutral-100"
          >
            <span className={cn('text-sm', current === 'none' ? 'text-neutral-500' : 'font-medium text-neutral-900')}>
              {resource.label}
            </span>
            {LEVELS.map(level =>
              level === 'none' || (resource.levels as readonly string[]).includes(level) ? (
                <RadioGroupItem
                  key={level}
                  value={level}
                  aria-label={`${resource.label}: ${LEVEL_LABEL[level]}`}
                  className="justify-self-center border-neutral-300"
                />
              ) : (
                <span key={level} aria-hidden className="justify-self-center text-neutral-300">
                  –
                </span>
              ),
            )}
          </RadioGroup>
        );
      })}
    </div>
  );
}

/**
 * One dropdown of templates, Custom last. The chosen option's description sits under it, and Custom
 * opens the grid there, starting from the template that was selected.
 */
function AccessField({
  value,
  onChange,
  children,
}: {
  value: AccessChoice;
  onChange: (value: AccessChoice) => void;
  children: ReactNode;
}) {
  const id = useId();
  const chosen = ACCESS_OPTIONS.find(option => option.value === value)!;
  return (
    <div>
      <FieldLabel htmlFor={id}>Access</FieldLabel>
      <Select value={value} onValueChange={next => onChange(next as AccessChoice)}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {ACCESS_OPTIONS.map(option => (
            <SelectItemWithDescription
              key={option.value}
              value={option.value}
              title={option.label}
              description={option.description}
            />
          ))}
        </SelectContent>
      </Select>
      {value === 'custom' ? (
        <div className="mt-3">{children}</div>
      ) : (
        <p className={cn(hintClass, 'mt-1.5')}>{chosen.description}</p>
      )}
    </div>
  );
}

const hintClass = 'text-[13px] text-neutral-500';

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
  const {run, prompt, prompting} = useStepUp();
  const editing = Boolean(existing);

  const [name, setName] = useState('');
  const [access, setAccess] = useState<AccessChoice>('full');
  const [permissions, setPermissions] = useState<ApiKeyPermissions>({});
  const [domainScope, setDomainScope] = useState<DomainScope>('all');
  const [domainIds, setDomainIds] = useState<string[]>([]);
  const [expiry, setExpiry] = useState<Expiry>('never');
  const [customDate, setCustomDate] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<ApiKeyWithSecret | null>(null);
  const nameId = useId();
  const expiryId = useId();
  const domainsId = useId();

  // Start from the key being edited, or from a blank form; closing throws away a shown key.
  useEffect(() => {
    if (!open) {
      setCreated(null);
      return;
    }
    setName(existing?.name ?? '');
    const existingPermissions = (existing?.permissions as ApiKeyPermissions | undefined) ?? {};
    setAccess(
      existing ? (matchApiKeyTemplate({...existing, permissions: existingPermissions})?.id ?? 'custom') : 'full',
    );
    setPermissions(existingPermissions);
    setDomainScope(existing?.domainRestricted ? 'some' : 'all');
    setDomainIds(existing?.domains.map(domain => domain.id) ?? []);
    setExpiry('never');
    setCustomDate('');
    setShowErrors(false);
    setServerError(null);
  }, [open, existing]);

  const template = API_KEY_TEMPLATES.find(item => item.id === access);
  const fullAccess = template?.fullAccess ?? false;
  const effectivePermissions = template ? template.permissions : permissions;
  const canSend = fullAccess || SENDING_RESOURCES.some(resource => effectivePermissions[resource] === 'write');

  const chooseAccess = (next: AccessChoice) => {
    if (next === 'custom' && template) {
      setPermissions(template.fullAccess ? permissionsAt('write') : {...template.permissions});
    }
    setAccess(next);
  };

  const chosenExpiry = editing ? null : expiryDate(expiry, customDate);
  const errors = {
    name: name.trim() ? null : 'Give the key a name, like “Production server”.',
    permissions:
      access === 'custom' && Object.keys(permissions).length === 0 ? 'Choose at least one permission.' : null,
    domains: canSend && domainScope === 'some' && domainIds.length === 0 ? 'Choose at least one domain.' : null,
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
      fullAccess,
      permissions: fullAccess ? {} : effectivePermissions,
      // A key that can't send keeps any limit it has, but an empty one is dropped rather than blocking the save.
      domainIds: domainScope === 'some' && domainIds.length > 0 ? domainIds : null,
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
        toast.success(`${scope.name} updated`);
        onSaved();
        onOpenChange(false);
      } else {
        const response = await run(() =>
          network.fetch<{data: ApiKeyWithSecret}, typeof ApiKeySchemas.create>(
            'POST',
            `/projects/${projectId}/api-keys`,
            {...scope, expiresAt: chosenExpiry},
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

  // Only rendered with an error, so a valid form keeps its spacing tight.
  const fieldError = (message: string | null) =>
    showErrors && message ? <FieldMessage error={message} className="mt-1.5" /> : null;

  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        // The key can't be shown again, so the reveal only closes through "Done".
        if (!next && (created || submitting)) return;
        onOpenChange(next);
      }}
    >
      <DialogContent
        showCloseButton={false}
        className={cn(accountDialogClass, 'sm:max-w-[30rem]', prompting && 'invisible')}
      >
        {created ? (
          <KeyRevealStep
            apiKey={created}
            description="This is the only time it’s shown. Put it in your server’s environment variables or secret manager."
            onDone={() => onOpenChange(false)}
          />
        ) : (
          <AccountDialogShell
            icon={KeyRound}
            title={editing ? `Edit ${existing!.name}` : 'Create API key'}
            description={
              editing
                ? 'Changes apply within a few seconds. To change when the key expires, roll it.'
                : 'One key per app or service, with only the access it needs.'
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
            <div className="grid gap-6">
              <div>
                <FieldLabel htmlFor={nameId}>Name</FieldLabel>
                <Input
                  id={nameId}
                  value={name}
                  maxLength={64}
                  autoFocus
                  autoComplete="off"
                  placeholder="Production server"
                  onChange={event => setName(event.target.value)}
                  aria-invalid={showErrors && errors.name !== null}
                  className={accountFieldClass}
                />
                {fieldError(errors.name)}
              </div>

              <AccessField value={access} onChange={chooseAccess}>
                <PermissionsMatrix
                  value={permissions}
                  onChange={setPermissions}
                  invalid={showErrors && errors.permissions !== null}
                />
                {fieldError(errors.permissions) ?? <p className={cn(hintClass, 'mt-1.5')}>Write includes read.</p>}
              </AccessField>

              {(canSend || !editing) && (
                <div>
                  {/* Two short choices on one row; a domain limit opens its checklist under both. */}
                  <div className={cn('grid gap-x-3 gap-y-6', canSend && !editing && 'sm:grid-cols-2')}>
                    {canSend && (
                      <div className="min-w-0">
                        <FieldLabel htmlFor={domainsId}>Sending domains</FieldLabel>
                        <Select value={domainScope} onValueChange={value => setDomainScope(value as DomainScope)}>
                          <SelectTrigger id={domainsId}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">Any verified domain</SelectItem>
                            <SelectItem value="some">Only some domains</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                    {!editing && (
                      <div className="min-w-0">
                        <FieldLabel htmlFor={expiryId}>Expires</FieldLabel>
                        <Select value={expiry} onValueChange={value => setExpiry(value as Expiry)}>
                          <SelectTrigger id={expiryId}>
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
                            type="date"
                            aria-label="Expiry date"
                            value={customDate}
                            onChange={event => setCustomDate(event.target.value)}
                            aria-invalid={showErrors && errors.expiry !== null}
                            className={cn(accountFieldClass, 'mt-2')}
                          />
                        )}
                        {fieldError(errors.expiry)}
                      </div>
                    )}
                  </div>

                  {canSend && domainScope === 'some' && (
                    <div className="mt-3">
                      {verifiedDomains.length === 0 ? (
                        <p className={hintClass}>
                          This project has no verified domains yet.{' '}
                          <Link
                            href="/settings?tab=domains"
                            className="font-medium text-neutral-900 underline underline-offset-2"
                          >
                            Add one
                          </Link>{' '}
                          first.
                        </p>
                      ) : (
                        <>
                          <ul
                            className={cn(
                              'max-h-44 divide-y divide-neutral-100 overflow-y-auto rounded-lg border',
                              showErrors && errors.domains ? 'border-red-500' : 'border-neutral-200',
                            )}
                          >
                            {verifiedDomains.map(domain => (
                              <li key={domain.id}>
                                <label className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm text-neutral-900 hover:bg-neutral-50">
                                  <Checkbox
                                    checked={domainIds.includes(domain.id)}
                                    onCheckedChange={checked =>
                                      setDomainIds(current =>
                                        checked === true
                                          ? [...current, domain.id]
                                          : current.filter(id => id !== domain.id),
                                      )
                                    }
                                  />
                                  {domain.domain}
                                </label>
                              </li>
                            ))}
                          </ul>
                          {fieldError(errors.domains) ?? (
                            <p className={cn(hintClass, 'mt-1.5')}>
                              Applies to emails, campaigns, templates and workflows.
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}

              {serverError && <FieldMessage error={serverError} className="-mt-3" />}
            </div>
          </AccountDialogShell>
        )}
      </DialogContent>
      {prompt}
    </Dialog>
  );
}

const ROLL_OPTIONS: {value: ApiKeyRollWindow; label: string; after: string}[] = [
  {value: 'now', label: 'Immediately', after: 'The old key has stopped working.'},
  {value: '1h', label: 'In 1 hour', after: 'The old key keeps working for 1 hour.'},
  {value: '24h', label: 'In 24 hours', after: 'The old key keeps working for 24 hours.'},
  {value: '7d', label: 'In 7 days', after: 'The old key keeps working for 7 days.'},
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
  const {run, prompt, prompting} = useStepUp();
  const [overlap, setOverlap] = useState<ApiKeyRollWindow>('24h');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rolled, setRolled] = useState<ApiKeyWithSecret | null>(null);
  // Keep the last key while the dialog animates out, so its copy doesn't vanish mid-fade.
  const [shown, setShown] = useState<ApiKeyMetadata | null>(apiKey);
  const selectId = useId();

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

  const option = ROLL_OPTIONS.find(item => item.value === overlap)!;
  const lastUsed = shown ? `${lastUsedText(shown)}.` : '';

  return (
    <Dialog
      open={apiKey !== null}
      onOpenChange={next => {
        if (!next && (rolled || submitting)) return;
        if (!next) onClose();
      }}
    >
      <DialogContent showCloseButton={false} className={cn(accountDialogClass, prompting && 'invisible')}>
        {rolled ? (
          <KeyRevealStep
            apiKey={rolled}
            description={`${option.after} This is the only time the new key is shown.`}
            onDone={onClose}
          />
        ) : (
          <AccountDialogShell
            icon={RefreshCw}
            title={`Roll ${shown?.name ?? 'key'}`}
            description="You get a new key with the same access and domains. Keep the old one working until the new one is deployed."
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
            <FieldLabel htmlFor={selectId}>Old key stops working</FieldLabel>
            <Select value={overlap} onValueChange={value => setOverlap(value as ApiKeyRollWindow)}>
              <SelectTrigger id={selectId}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ROLL_OPTIONS.map(item => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldMessage
              className="mt-1.5"
              error={error}
              hint={overlap === 'now' ? `Anything still using it fails right away. ${lastUsed}` : lastUsed}
            />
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
  const {run, prompt, prompting} = useStepUp();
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
          {reason: reason.trim() || undefined},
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
      <DialogContent showCloseButton={false} className={cn(accountDialogClass, prompting && 'invisible')}>
        <AccountDialogShell
          icon={Ban}
          tone="destructive"
          title={`Revoke ${shown?.name ?? 'key'}?`}
          description={`Anything using this key stops working right away. This can’t be undone. ${
            shown ? `${lastUsedText(shown)}.` : ''
          }`}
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
          <FieldLabel htmlFor={reasonId}>
            Reason <span className="font-normal text-neutral-500">(optional)</span>
          </FieldLabel>
          <Input
            id={reasonId}
            value={reason}
            maxLength={200}
            autoComplete="off"
            placeholder="Leaked in a public repository"
            onChange={event => setReason(event.target.value)}
          />
          <FieldMessage className="mt-1.5" error={error} hint="Kept with the revoked key, for your team." />
        </AccountDialogShell>
      </DialogContent>
      {prompt}
    </Dialog>
  );
}
