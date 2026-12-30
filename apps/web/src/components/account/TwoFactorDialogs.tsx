import type {UserSchemas} from '@plunk/shared';
import type {
  MfaFactorAdded,
  MfaFactorSummary,
  MfaMethod,
  MfaRecoveryCodes,
  MfaStatus,
  MfaTotpSetup,
} from '@plunk/types';
import {Button, Checkbox, cn, FormDialogBody, Input, Label} from '@plunk/ui';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Fingerprint,
  KeyRound,
  LockKeyhole,
  type LucideIcon,
  Pencil,
  ShieldCheck,
  ShieldOff,
  Trash2,
} from 'lucide-react';
import {QRCodeSVG} from 'qrcode.react';
import {useId, useState} from 'react';
import {toast} from 'sonner';

import {downloadText} from '../../lib/downloadText';
import {formatDateTime} from '../../lib/format';
import {useCopy} from '../../lib/hooks/useCopy';
import {useRefocus} from '../../lib/hooks/useRefocus';
import {network} from '../../lib/network';
import {
  createPasskey,
  deviceName,
  type PasskeyCreationOptions,
  type PasskeyRequestOptions,
  supportsPasskeys,
} from '../../lib/passkeys';
import {OneTimeCodeInput} from '../auth/OneTimeCodeInput';
import {PASSKEY_CANCELLED_HINT, SecondFactorField} from '../auth/SecondFactorField';
import {useSecondFactor} from '../auth/useSecondFactor';
import {type Choice, ChoiceCards} from '../ChoiceCards';
import {FieldMessage, invalidFieldClass} from '../FieldMessage';
import {useRequest} from '../useRequest';

/** The base32 secret in groups of four, as authenticator apps show it. */
function groupSecret(secret: string): string {
  return secret.match(/.{1,4}/g)?.join(' ') ?? secret;
}

const codeActionClass =
  'flex flex-1 items-center justify-center gap-2 py-2.5 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-100 hover:text-neutral-900 focus-visible:bg-neutral-50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset';

/** The codes, a copy and a download, and an acknowledgement before the dialog can close. */
function RecoveryCodes({
  codes,
  email,
  step,
  onDone,
}: {
  codes: string[];
  email: string;
  step?: string;
  onDone: () => void;
}) {
  const [saved, setSaved] = useState(false);
  const {copied, copy} = useCopy();
  const checkboxId = useId();

  const download = () => {
    const body = [
      `Plunk recovery codes for ${email}`,
      `Created ${formatDateTime(new Date())}`,
      '',
      ...codes,
      '',
      'Each code logs you in once if you lose your phone, passkey or security key.',
      'Creating new codes makes these stop working.',
      '',
    ].join('\n');

    downloadText('plunk-recovery-codes.txt', body);
  };

  return (
    <FormDialogBody
      icon={KeyRound}
      step={step}
      title="Save your recovery codes"
      description="If you lose your device, each code lets you log in once. This is the only time they’re shown."
      onSubmit={onDone}
      submitText="Done"
      canSubmit={saved}
      mustAcknowledge
    >
      <div className="overflow-hidden rounded-lg border border-neutral-200">
        <ol className="grid grid-cols-2 gap-x-6 gap-y-2.5 bg-neutral-50 px-5 py-4 font-mono text-sm text-neutral-900 tabular-nums">
          {codes.map(code => (
            <li key={code} className="select-all">
              {code}
            </li>
          ))}
        </ol>
        <div className="flex border-t border-neutral-200 bg-white">
          {/* Focus lands here when the codes appear, so the next keypress is the obvious next step. */}
          <button type="button" autoFocus onClick={() => void copy(codes.join('\n'))} className={codeActionClass}>
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button type="button" onClick={download} className={cn(codeActionClass, 'border-l border-neutral-200')}>
            <Download className="h-4 w-4" />
            Download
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
          I’ve saved these codes somewhere safe
        </Label>
      </div>
    </FormDialogBody>
  );
}

function PasswordField({
  value,
  onChange,
  disabled,
  error,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  error?: string | null;
}) {
  const id = useId();
  const ref = useRefocus<HTMLInputElement>(disabled);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="flex h-5 items-center">
        Password
      </Label>
      <Input
        ref={ref}
        id={id}
        type="password"
        autoComplete="current-password"
        value={value}
        onChange={event => onChange(event.target.value)}
        disabled={disabled}
        aria-invalid={!!error}
        className={invalidFieldClass}
        autoFocus
      />
      <FieldMessage error={error} />
    </div>
  );
}

/** The password and a second factor, which every change to a 2FA setup asks for. */
function useIdentity(methods: MfaMethod[]) {
  const request = useRequest();
  const factor = useSecondFactor(request.isBusy, methods);
  const [password, setPassword] = useState('');
  const needsFactor = methods.length > 0;

  return {
    request,
    factor,
    password,
    setPassword,
    needsFactor,
    isPasskey: needsFactor && factor.method === 'passkey',
    canSubmit: password !== '' && (!needsFactor || factor.isComplete),
    /** What to send. Asking for the passkey checks the password first, so a wrong one doesn't cost a touch. */
    credentials: async (typed?: string) => ({
      password,
      ...(needsFactor &&
        (await factor.answer(
          () =>
            network.fetch<PasskeyRequestOptions, typeof UserSchemas.mfaPassword>(
              'POST',
              '/users/@me/mfa/passkey-options',
              {password},
            ),
          typed,
        ))),
    }),
  };
}

/** The fields for `useIdentity`. The last one also carries the server's answer. */
function IdentityFields({
  identity,
  onComplete,
}: {
  identity: ReturnType<typeof useIdentity>;
  onComplete: (typed: string) => unknown;
}) {
  const {request, factor, password, setPassword, needsFactor} = identity;

  return (
    <div className="grid gap-2">
      <PasswordField
        value={password}
        onChange={value => {
          setPassword(value);
          request.clearError();
        }}
        disabled={request.isBusy}
        error={needsFactor ? null : request.error}
      />
      {needsFactor && (
        <SecondFactorField
          factor={factor}
          busy={request.isBusy}
          error={request.error}
          hint={request.passkeyCancelled ? PASSKEY_CANCELLED_HINT : undefined}
          onEdit={request.clearError}
          onComplete={value => password && onComplete(value)}
        />
      )}
    </div>
  );
}

const FACTOR_CHOICES: Record<'passkey' | 'totp', Choice<'passkey' | 'totp'>> = {
  passkey: {
    value: 'passkey',
    title: 'Passkey or security key',
    description: 'Touch ID, Windows Hello or YubiKey.',
  },
  totp: {
    value: 'totp',
    title: 'Authenticator app',
    description: 'A 6-digit code from your phone.',
  },
};

/** The first step when there is only one kind to add, and so nothing to choose. */
const SINGLE_CHOICE = {
  passkey: {title: 'Add a passkey', description: 'This device, your phone or a security key such as a YubiKey.'},
  totp: {
    title: 'Add an authenticator app',
    description: 'You can then also log in with a 6-digit code from your phone.',
  },
};

/** The kinds of factor this user can still add, in this browser. */
export function addableFactors(status: MfaStatus): ('passkey' | 'totp')[] {
  if (!status.available) return [];
  return [
    ...(status.passkeysAvailable && supportsPasskeys() ? (['passkey'] as const) : []),
    ...(status.factors.some(factor => factor.type === 'totp') ? [] : (['totp'] as const)),
  ];
}

interface TwoFactorFormProps {
  status: MfaStatus;
  email: string;
  onClose: () => void;
  onChanged: () => void;
}

/** Pick a method and confirm, then set it up, then (the first time) save the recovery codes. */
export function AddFactorForm({status, email, onClose, onChanged}: TwoFactorFormProps) {
  // As they were on opening: adding the factor changes them while the last step is still on screen
  const [{isFirst, addable, methods}] = useState(() => ({
    isFirst: status.factors.length === 0,
    addable: addableFactors(status),
    methods: status.methods,
  }));
  const identity = useIdentity(methods);
  const [choice, setChoice] = useState(addable[0] ?? 'totp');
  const [setup, setSetup] = useState<
    {type: 'totp'; totp: MfaTotpSetup} | {type: 'passkey'; options: PasskeyCreationOptions} | null
  >(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const {request} = identity;
  const step = (n: number) => `Step ${n} of ${isFirst ? 3 : 2}`;

  const onAdded = (codes: string[] | null) => {
    onChanged();
    if (codes) {
      setRecoveryCodes(codes);
    } else {
      toast.success(setup?.type === 'passkey' ? 'Passkey added' : 'Authenticator app added');
      onClose();
    }
  };

  if (recoveryCodes) {
    return <RecoveryCodes codes={recoveryCodes} email={email} step={step(3)} onDone={onClose} />;
  }

  if (setup?.type === 'totp') {
    return <ConnectAppForm setup={setup.totp} step={step(2)} onAdded={onAdded} />;
  }

  if (setup?.type === 'passkey') {
    return <CreatePasskeyForm options={setup.options} step={step(2)} onAdded={onAdded} />;
  }

  const hasChoice = addable.length > 1;
  const copy = isFirst
    ? {
        title: 'Set up two-factor authentication',
        description: hasChoice
          ? 'Choose what Plunk asks for after your password.'
          : 'After your password, Plunk will ask for a 6-digit code from your phone.',
      }
    : hasChoice
      ? {
          title: 'Add another method',
          description: 'You can log in with any of your methods, so losing one doesn’t lock you out.',
        }
      : SINGLE_CHOICE[choice];

  const start = async (typed?: string) => {
    const ok = await request.send(async () => {
      const credentials = await identity.credentials(typed);
      if (choice === 'totp') {
        const totp = await network.fetch<MfaTotpSetup, typeof UserSchemas.mfaAddFactor>(
          'POST',
          '/users/@me/mfa/totp',
          credentials,
        );
        setSetup({type: 'totp', totp});
      } else {
        const options = await network.fetch<PasskeyCreationOptions, typeof UserSchemas.mfaAddFactor>(
          'POST',
          '/users/@me/mfa/passkeys',
          credentials,
        );
        setSetup({type: 'passkey', options});
      }
    }, 'Couldn’t start setup. Try again.');
    if (!ok) identity.factor.clear();
  };

  return (
    <FormDialogBody
      icon={isFirst ? LockKeyhole : ShieldCheck}
      step={step(1)}
      {...copy}
      onSubmit={() => start()}
      submitText={identity.isPasskey ? 'Confirm with passkey' : 'Continue'}
      busyText={identity.isPasskey ? 'Waiting…' : 'Checking…'}
      canSubmit={identity.canSubmit}
      busy={request.isBusy}
    >
      <div className="grid gap-5">
        {hasChoice && (
          <ChoiceCards
            name="factor"
            label="Method"
            choices={addable.map(type => FACTOR_CHOICES[type])}
            value={choice}
            onChange={setChoice}
            disabled={request.isBusy}
          />
        )}
        <IdentityFields identity={identity} onComplete={start} />
      </div>
    </FormDialogBody>
  );
}

function NameField({
  value,
  onChange,
  disabled,
  error,
  hint,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  error: string | null;
  hint?: string;
}) {
  const id = useId();
  const ref = useRefocus<HTMLInputElement>(disabled);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="flex h-5 items-center">
        Name
      </Label>
      <Input
        ref={ref}
        id={id}
        value={value}
        maxLength={64}
        autoComplete="off"
        spellCheck={false}
        onFocus={event => event.target.select()}
        onChange={event => onChange(event.target.value)}
        disabled={disabled}
        aria-invalid={error !== null}
        className={invalidFieldClass}
        autoFocus
      />
      <FieldMessage error={error} hint={hint} />
    </div>
  );
}

function CreatePasskeyForm({
  options,
  step,
  onAdded,
}: {
  options: PasskeyCreationOptions;
  step: string;
  onAdded: (recoveryCodes: string[] | null) => void;
}) {
  const request = useRequest();
  const [name, setName] = useState(deviceName);

  const create = () =>
    request.send(async () => {
      const passkey = await createPasskey(options);
      const {recoveryCodes} = await network.fetch<MfaFactorAdded, typeof UserSchemas.mfaPasskeyVerify>(
        'POST',
        '/users/@me/mfa/passkeys/verify',
        {passkey, name},
      );
      onAdded(recoveryCodes);
    }, 'Couldn’t add the passkey. Try again.');

  return (
    <FormDialogBody
      icon={Fingerprint}
      step={step}
      title="Create your passkey"
      description="Your browser asks where to keep it: this device, your phone, a password manager or a security key."
      onSubmit={create}
      submitText="Create passkey"
      busyText="Waiting…"
      canSubmit={name.trim() !== ''}
      busy={request.isBusy}
    >
      <NameField
        value={name}
        onChange={value => {
          setName(value);
          request.clearError();
        }}
        disabled={request.isBusy}
        error={request.error}
        hint={
          request.passkeyCancelled
            ? 'No passkey was added. Try again when you’re ready.'
            : 'To tell your passkeys apart.'
        }
      />
    </FormDialogBody>
  );
}

export function RenamePasskeyForm({
  factor,
  onClose,
  onChanged,
}: {
  factor: MfaFactorSummary;
  onClose: () => void;
  onChanged: () => void;
}) {
  const request = useRequest();
  const [name, setName] = useState(factor.name ?? '');

  const rename = () =>
    request.send(async () => {
      await network.fetch<{success: boolean}, typeof UserSchemas.mfaPasskeyRename>(
        'PATCH',
        `/users/@me/mfa/passkeys/${factor.id}`,
        {name},
      );
      onChanged();
      toast.success('Passkey renamed');
      onClose();
    }, 'Couldn’t rename the passkey. Try again.');

  return (
    <FormDialogBody
      icon={Pencil}
      title="Rename passkey"
      description="Only changes what it’s called in Plunk."
      onSubmit={rename}
      submitText="Rename"
      busyText="Saving…"
      canSubmit={name.trim() !== '' && name.trim() !== factor.name}
      busy={request.isBusy}
    >
      <NameField
        value={name}
        onChange={value => {
          setName(value);
          request.clearError();
        }}
        disabled={request.isBusy}
        error={request.error}
      />
    </FormDialogBody>
  );
}

function ConnectAppForm({
  setup,
  step,
  onAdded,
}: {
  setup: MfaTotpSetup;
  step: string;
  onAdded: (recoveryCodes: string[] | null) => void;
}) {
  const request = useRequest();
  const code = useSecondFactor(request.isBusy, ['totp']);
  const {copied, copy} = useCopy();
  const codeId = useId();

  const verify = async (value = code.code) => {
    const ok = await request.send(async () => {
      const {recoveryCodes} = await network.fetch<MfaFactorAdded, typeof UserSchemas.mfaTotpVerify>(
        'POST',
        '/users/@me/mfa/totp/verify',
        {code: value},
      );
      onAdded(recoveryCodes);
    }, 'That code didn’t work. Try the newest one.');
    if (!ok) code.clear();
  };

  return (
    <FormDialogBody
      icon={ShieldCheck}
      step={step}
      title="Connect an authenticator app"
      description="Scan the QR code with an app like 1Password, Google Authenticator or Authy."
      onSubmit={verify}
      submitText="Continue"
      busyText="Checking…"
      canSubmit={code.isComplete}
      busy={request.isBusy}
    >
      <div className="flex flex-col items-center rounded-xl border border-neutral-200/80 bg-neutral-50 px-5 pt-6 pb-4">
        <div className="always-light rounded-lg bg-white p-3 shadow-[0_1px_2px_rgba(0,0,0,0.05)] ring-1 ring-neutral-200">
          <QRCodeSVG value={setup.uri} size={152} level="M" marginSize={0} title="QR code for your authenticator app" />
        </div>

        {/* On a phone the authenticator is on the same device, so there is nothing to
            scan with. Authenticator apps register otpauth:// links instead. */}
        <Button asChild variant="outline" size="sm" className="mt-4 bg-white sm:hidden">
          <a href={setup.uri}>
            <ExternalLink />
            Open in authenticator app
          </a>
        </Button>

        <p className="mt-4 text-[13px] text-neutral-500">Can’t scan it? Enter this key instead.</p>
        <div className="mt-1.5 flex h-8 max-w-full items-center gap-1 rounded-md bg-white pr-1 pl-3 ring-1 ring-neutral-200">
          <code className="truncate font-mono text-xs tracking-wide text-neutral-900 select-all">
            {groupSecret(setup.secret)}
          </code>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-6 w-6 shrink-0 text-neutral-500 hover:text-neutral-900"
            onClick={() => void copy(setup.secret)}
            aria-label={copied ? 'Key copied' : 'Copy key'}
          >
            {copied ? <Check /> : <Copy />}
          </Button>
        </div>
      </div>

      <div className="mt-6 flex flex-col items-center">
        <Label htmlFor={codeId}>Then enter the 6-digit code from the app</Label>
        <OneTimeCodeInput
          {...code.inputProps}
          id={codeId}
          className="mt-3"
          onChange={value => {
            code.inputProps.onChange(value);
            request.clearError();
          }}
          onComplete={verify}
          aria-invalid={request.error !== null}
          autoFocus
        />
        <FieldMessage error={request.error} className="mt-2 text-center" />
      </div>
    </FormDialogBody>
  );
}

interface IdentityActionCopy {
  title: string;
  description: string;
  submitText: string;
  busyText: string;
  icon: LucideIcon;
  variant: 'default' | 'destructive';
  path: string;
  /** The toast afterwards; unused when new recovery codes are shown instead. */
  doneText?: string;
}

export const DISABLE: IdentityActionCopy = {
  title: 'Turn off two-factor authentication?',
  description: 'Logging in will only need your password. Your passkeys, app and recovery codes stop working.',
  submitText: 'Turn off',
  busyText: 'Turning off…',
  icon: ShieldOff,
  variant: 'destructive',
  path: '/users/@me/mfa/disable',
  doneText: 'Two-factor authentication is off',
};

export const REGENERATE: IdentityActionCopy = {
  title: 'Create new recovery codes?',
  description: 'You get 10 new codes, and your current ones stop working.',
  submitText: 'Create new codes',
  busyText: 'Creating…',
  icon: KeyRound,
  variant: 'default',
  path: '/users/@me/mfa/recovery-codes',
};

export function removal(factor: MfaFactorSummary): IdentityActionCopy {
  const isPasskey = factor.type === 'passkey';
  return {
    title: isPasskey ? `Remove ${factor.name}?` : 'Remove your authenticator app?',
    description: isPasskey
      ? 'It stops working in Plunk right away. Your other methods and recovery codes keep working.'
      : 'Its codes stop working in Plunk right away. Your other methods and recovery codes keep working.',
    submitText: 'Remove',
    busyText: 'Removing…',
    icon: Trash2,
    variant: 'destructive',
    path: `/users/@me/mfa/factors/${factor.id}/remove`,
    doneText: isPasskey ? 'Passkey removed' : 'Authenticator app removed',
  };
}

/** Needs the password and a second factor: turning 2FA off, removing a factor, new recovery codes. */
export function ConfirmIdentityForm({
  action: {path, doneText, ...copy},
  status,
  email,
  onClose,
  onChanged,
}: TwoFactorFormProps & {action: IdentityActionCopy}) {
  const [methods] = useState(status.methods);
  const identity = useIdentity(methods);
  const {request} = identity;
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);

  if (recoveryCodes) {
    return <RecoveryCodes codes={recoveryCodes} email={email} onDone={onClose} />;
  }

  const submit = async (typed?: string) => {
    const ok = await request.send(async () => {
      const response = await network.fetch<MfaRecoveryCodes | {success: boolean}, typeof UserSchemas.mfaConfirm>(
        'POST',
        path,
        await identity.credentials(typed),
      );
      onChanged();

      if ('recoveryCodes' in response) {
        setRecoveryCodes(response.recoveryCodes);
      } else {
        if (doneText) toast.success(doneText);
        onClose();
      }
    }, 'Something went wrong. Try again.');
    if (!ok) identity.factor.clear();
  };

  return (
    <FormDialogBody
      {...copy}
      busyText={identity.isPasskey ? 'Waiting…' : copy.busyText}
      onSubmit={() => submit()}
      canSubmit={identity.canSubmit}
      busy={request.isBusy}
    >
      <IdentityFields identity={identity} onComplete={submit} />
    </FormDialogBody>
  );
}
