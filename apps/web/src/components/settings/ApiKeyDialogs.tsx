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
  FormDialog,
  FormDialogBody,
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
import {type ReactNode, useId, useState} from 'react';
import {toast} from 'sonner';

import {formatRelativeTime} from '../../lib/format';
import {useCopy} from '../../lib/hooks/useCopy';
import {useDomains} from '../../lib/hooks/useDomains';
import {network} from '../../lib/network';
import {CopiedSwap} from '../CopiedSwap';
import {FieldMessage, invalidFieldClass} from '../FieldMessage';
import {useStepUp} from '../StepUp';
import {useRequest} from '../useRequest';

/** How a stored key is shown: its prefix and last four characters, never more. */
export function maskedKey(key: Pick<ApiKeyMetadata, 'format' | 'lastFour'>): string {
  return `${key.format === 'V1' ? 'sk_plunk_' : 'sk_'}…${key.lastFour}`;
}

export function lastUsedText(key: Pick<ApiKeyMetadata, 'lastUsedAt'>): string {
  return key.lastUsedAt ? `Last used ${formatRelativeTime(key.lastUsedAt)}` : 'Never used';
}

function FieldLabel({htmlFor, children}: {htmlFor: string; children: ReactNode}) {
  return (
    <Label htmlFor={htmlFor} className="mb-2 block text-sm font-medium text-neutral-900">
      {children}
    </Label>
  );
}

/** The one time a key is shown. */
function KeyReveal({apiKey, description, onDone}: {apiKey: ApiKeyWithSecret; description: string; onDone: () => void}) {
  const {copied, copy} = useCopy();

  return (
    <FormDialogBody
      icon={KeyRound}
      title="Save your new key"
      description={description}
      onSubmit={onDone}
      submitText="Done"
      mustAcknowledge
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
          onClick={() => void copy(apiKey.key)}
          className="shrink-0 bg-white"
        >
          <CopiedSwap copied={copied} idle={<Copy />} done={<Check className="text-green-600" />} />
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
    </FormDialogBody>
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

const isPast = (date: Date) => date.getTime() <= Date.now();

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
 * does that). Creating ends on the key itself, which is shown only then.
 */
export function ApiKeyFormDialog({open, onClose, ...form}: {open: boolean} & ApiKeyFormProps) {
  const {isPrompting} = useStepUp();
  return (
    <FormDialog open={open} onClose={onClose} hidden={isPrompting} className="sm:max-w-[30rem]">
      <ApiKeyForm onClose={onClose} {...form} />
    </FormDialog>
  );
}

interface ApiKeyFormProps {
  projectId: string;
  onClose: () => void;
  existing?: ApiKeyMetadata | null;
  onSaved: () => void;
  /** Gets the new key, for pages that fill it in. */
  onCreated?: (key: ApiKeyWithSecret) => void;
}

function ApiKeyForm({projectId, onClose, existing, onSaved, onCreated}: ApiKeyFormProps) {
  const {domains} = useDomains(projectId);
  const verifiedDomains = (domains ?? []).filter(domain => domain.verified);
  const request = useRequest();
  const editing = !!existing;
  const existingPermissions = (existing?.permissions as ApiKeyPermissions | undefined) ?? {};

  const [name, setName] = useState(existing?.name ?? '');
  const [access, setAccess] = useState<AccessChoice>(
    existing ? (matchApiKeyTemplate({...existing, permissions: existingPermissions})?.id ?? 'custom') : 'full',
  );
  const [permissions, setPermissions] = useState(existingPermissions);
  const [domainScope, setDomainScope] = useState<DomainScope>(existing?.domainRestricted ? 'some' : 'all');
  const [domainIds, setDomainIds] = useState(existing?.domains.map(domain => domain.id) ?? []);
  const [expiry, setExpiry] = useState<Expiry>('never');
  const [customDate, setCustomDate] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const [created, setCreated] = useState<ApiKeyWithSecret | null>(null);
  const nameId = useId();
  const expiryId = useId();
  const domainsId = useId();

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
      !editing && expiry === 'custom' && (!chosenExpiry || isPast(chosenExpiry)) ? 'Pick a date after today.' : null,
  };
  const valid = !Object.values(errors).some(Boolean);

  const submit = async () => {
    setShowErrors(true);
    if (!valid) return;

    const scope = {
      name: name.trim(),
      fullAccess,
      permissions: fullAccess ? {} : effectivePermissions,
      // A key that can't send keeps any limit it has, but an empty one is dropped rather than blocking the save.
      domainIds: domainScope === 'some' && domainIds.length > 0 ? domainIds : null,
    };

    await request.send(async () => {
      if (existing) {
        await network.fetch<unknown, typeof ApiKeySchemas.update>(
          'PATCH',
          `/projects/${projectId}/api-keys/${existing.id}`,
          scope,
        );
        toast.success(`${scope.name} updated`);
        onClose();
      } else {
        const {data} = await network.fetch<{data: ApiKeyWithSecret}, typeof ApiKeySchemas.create>(
          'POST',
          `/projects/${projectId}/api-keys`,
          {...scope, expiresAt: chosenExpiry},
        );
        setCreated(data);
        onCreated?.(data);
      }
      onSaved();
    }, 'Couldn’t save the key. Try again.');
  };

  // Only rendered with an error, so a valid form keeps its spacing tight.
  const fieldError = (message: string | null) =>
    showErrors && message ? <FieldMessage error={message} className="mt-1.5" /> : null;

  if (created) {
    return (
      <KeyReveal
        apiKey={created}
        description="This is the only time it’s shown. Put it in your server’s environment variables or secret manager."
        onDone={onClose}
      />
    );
  }

  return (
    <FormDialogBody
      icon={KeyRound}
      title={existing ? `Edit ${existing.name}` : 'Create API key'}
      description={
        editing
          ? 'Changes apply within a few seconds. To change when the key expires, roll it.'
          : 'One key per app or service, with only the access it needs.'
      }
      onSubmit={submit}
      submitText={editing ? 'Save changes' : 'Create key'}
      busyText={editing ? 'Saving…' : 'Creating…'}
      busy={request.isBusy}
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
            className={invalidFieldClass}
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
                      className={cn(invalidFieldClass, 'mt-2')}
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
                                  checked === true ? [...current, domain.id] : current.filter(id => id !== domain.id),
                                )
                              }
                            />
                            {domain.domain}
                          </label>
                        </li>
                      ))}
                    </ul>
                    {fieldError(errors.domains) ?? (
                      <p className={cn(hintClass, 'mt-1.5')}>Applies to emails, campaigns, templates and workflows.</p>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {request.error && <FieldMessage error={request.error} className="-mt-3" />}
      </div>
    </FormDialogBody>
  );
}

const ROLL_OPTIONS: {value: ApiKeyRollWindow; label: string; after: string}[] = [
  {value: 'now', label: 'Immediately', after: 'The old key has stopped working.'},
  {value: '1h', label: 'In 1 hour', after: 'The old key keeps working for 1 hour.'},
  {value: '24h', label: 'In 24 hours', after: 'The old key keeps working for 24 hours.'},
  {value: '7d', label: 'In 7 days', after: 'The old key keeps working for 7 days.'},
];

interface KeyActionProps {
  projectId: string;
  apiKey: ApiKeyMetadata;
  onClose: () => void;
  onChanged: () => void;
}

type KeyActionDialogProps = Omit<KeyActionProps, 'apiKey'> & {apiKey: ApiKeyMetadata | null};

/**
 * Replaces a key with a new one that has the same name, access and domains. The old key keeps
 * working for the chosen window, so the new one can be deployed first.
 */
export function RollApiKeyDialog({apiKey, ...form}: KeyActionDialogProps) {
  const {isPrompting} = useStepUp();
  return (
    <FormDialog open={apiKey !== null} onClose={form.onClose} hidden={isPrompting}>
      {apiKey && <RollApiKeyForm apiKey={apiKey} {...form} />}
    </FormDialog>
  );
}

function RollApiKeyForm({projectId, apiKey, onClose, onChanged}: KeyActionProps) {
  const request = useRequest();
  const [overlap, setOverlap] = useState<ApiKeyRollWindow>('24h');
  const [rolled, setRolled] = useState<ApiKeyWithSecret | null>(null);
  const selectId = useId();
  const option = ROLL_OPTIONS.find(item => item.value === overlap)!;
  const lastUsed = `${lastUsedText(apiKey)}.`;

  const roll = () =>
    request.send(async () => {
      const {data} = await network.fetch<{data: {key: ApiKeyWithSecret}}, typeof ApiKeySchemas.roll>(
        'POST',
        `/projects/${projectId}/api-keys/${apiKey.id}/roll`,
        {oldKeyExpiresIn: overlap},
      );
      setRolled(data.key);
      onChanged();
    }, 'Couldn’t roll the key. Try again.');

  if (rolled) {
    return (
      <KeyReveal
        apiKey={rolled}
        description={`${option.after} This is the only time the new key is shown.`}
        onDone={onClose}
      />
    );
  }

  return (
    <FormDialogBody
      icon={RefreshCw}
      title={`Roll ${apiKey.name}`}
      description="You get a new key with the same access and domains. Keep the old one working until the new one is deployed."
      onSubmit={roll}
      submitText="Roll key"
      busyText="Rolling…"
      busy={request.isBusy}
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
        error={request.error}
        hint={overlap === 'now' ? `Anything still using it fails right away. ${lastUsed}` : lastUsed}
      />
    </FormDialogBody>
  );
}

/** Revokes a key at once, with an optional reason that the revoked list shows later. */
export function RevokeApiKeyDialog({apiKey, ...form}: KeyActionDialogProps) {
  const {isPrompting} = useStepUp();
  return (
    <FormDialog open={apiKey !== null} onClose={form.onClose} hidden={isPrompting}>
      {apiKey && <RevokeApiKeyForm apiKey={apiKey} {...form} />}
    </FormDialog>
  );
}

function RevokeApiKeyForm({projectId, apiKey, onClose, onChanged}: KeyActionProps) {
  const request = useRequest();
  const [reason, setReason] = useState('');
  const reasonId = useId();

  const revoke = () =>
    request.send(async () => {
      await network.fetch<unknown, typeof ApiKeySchemas.revoke>(
        'POST',
        `/projects/${projectId}/api-keys/${apiKey.id}/revoke`,
        {reason: reason.trim() || undefined},
      );
      toast.success(`${apiKey.name} revoked`);
      onChanged();
      onClose();
    }, 'Couldn’t revoke the key. Try again.');

  return (
    <FormDialogBody
      icon={Ban}
      variant="destructive"
      title={`Revoke ${apiKey.name}?`}
      description={`Anything using this key stops working right away. This can’t be undone. ${lastUsedText(apiKey)}.`}
      onSubmit={revoke}
      submitText="Revoke key"
      busyText="Revoking…"
      busy={request.isBusy}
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
      <FieldMessage className="mt-1.5" error={request.error} hint="Kept with the revoked key, for your team." />
    </FormDialogBody>
  );
}
