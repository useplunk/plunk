import type {UserSchemas} from '@plunk/shared';
import type {MfaRecoveryCodes, MfaStatus, MfaTotpSetup} from '@plunk/types';
import {Badge, Button, Checkbox, cn, FormDialog, FormDialogBody, Input, Label} from '@plunk/ui';
import {Check, Copy, Download, ExternalLink, KeyRound, LockKeyhole, ShieldCheck, ShieldOff} from 'lucide-react';
import {QRCodeSVG} from 'qrcode.react';
import {useId, useState} from 'react';
import {toast} from 'sonner';
import useSWR from 'swr';

import {downloadText} from '../../lib/downloadText';
import {formatDate, formatDateTime} from '../../lib/format';
import {useCopy} from '../../lib/hooks/useCopy';
import {network} from '../../lib/network';
import {OneTimeCodeInput} from '../auth/OneTimeCodeInput';
import {SecondFactorField} from '../auth/SecondFactorField';
import {useOneTimeCode} from '../auth/useOneTimeCode';
import {FieldMessage, invalidFieldClass} from '../FieldMessage';
import {useRequest} from '../useRequest';

import {AccountRow} from './AccountSection';

const TOTAL_RECOVERY_CODES = 10;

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
      'Each code logs you in once if you lose access to your authenticator app.',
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
      description="If you lose your phone, each code lets you log in once. This is the only time they’re shown."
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
          I’ve saved these codes away from my phone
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
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="flex h-5 items-center">
        Password
      </Label>
      <Input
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

interface TwoFactorFormProps {
  email: string;
  onClose: () => void;
  onChanged: () => void;
}

/** Password, then the authenticator app, then the recovery codes. */
function SetupForm({email, onClose, onChanged}: TwoFactorFormProps) {
  const request = useRequest();
  const [password, setPassword] = useState('');
  const [setup, setSetup] = useState<MfaTotpSetup | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);

  if (recoveryCodes) {
    return <RecoveryCodes codes={recoveryCodes} email={email} step="Step 3 of 3" onDone={onClose} />;
  }

  if (setup) {
    return (
      <ConnectAppForm
        setup={setup}
        onConnected={codes => {
          setRecoveryCodes(codes);
          onChanged();
        }}
      />
    );
  }

  const start = () =>
    request.send(async () => {
      setSetup(
        await network.fetch<MfaTotpSetup, typeof UserSchemas.mfaTotpStart>('POST', '/users/@me/mfa/totp', {password}),
      );
    }, 'Couldn’t start setup. Try again.');

  return (
    <FormDialogBody
      icon={LockKeyhole}
      step="Step 1 of 3"
      title="Confirm it’s you"
      description="Enter your password to set up two-factor authentication."
      onSubmit={start}
      submitText="Continue"
      busyText="Checking…"
      canSubmit={password !== ''}
      busy={request.isBusy}
    >
      <PasswordField
        value={password}
        onChange={value => {
          setPassword(value);
          request.clearError();
        }}
        disabled={request.isBusy}
        error={request.error}
      />
    </FormDialogBody>
  );
}

function ConnectAppForm({setup, onConnected}: {setup: MfaTotpSetup; onConnected: (recoveryCodes: string[]) => void}) {
  const request = useRequest();
  const code = useOneTimeCode(request.isBusy);
  const {copied, copy} = useCopy();
  const codeId = useId();

  const verify = async (value = code.code) => {
    const ok = await request.send(async () => {
      const {recoveryCodes} = await network.fetch<MfaRecoveryCodes, typeof UserSchemas.mfaTotpVerify>(
        'POST',
        '/users/@me/mfa/totp/verify',
        {code: value},
      );
      onConnected(recoveryCodes);
    }, 'That code didn’t work. Try the newest one.');
    if (!ok) code.clear();
  };

  return (
    <FormDialogBody
      icon={ShieldCheck}
      step="Step 2 of 3"
      title="Connect an authenticator app"
      description="Scan the QR code with an app like 1Password, Google Authenticator or Authy."
      onSubmit={verify}
      submitText="Continue"
      busyText="Checking…"
      canSubmit={code.isComplete}
      busy={request.isBusy}
    >
      <div className="flex flex-col items-center rounded-xl border border-neutral-200/80 bg-neutral-50 px-5 pt-6 pb-4">
        <div className="rounded-lg bg-white p-3 shadow-[0_1px_2px_rgba(0,0,0,0.05)] ring-1 ring-neutral-200">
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
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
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

/** What needs the password and a code: turning it off, and replacing the recovery codes. */
const IDENTITY_ACTIONS = {
  disable: {
    title: 'Turn off two-factor authentication?',
    description: 'Logging in will only need your password. Your authenticator app and recovery codes stop working.',
    submitText: 'Turn off',
    busyText: 'Turning off…',
    icon: ShieldOff,
    variant: 'destructive',
    path: '/users/@me/mfa/disable',
  },
  regenerate: {
    title: 'Create new recovery codes?',
    description: 'You get 10 new codes, and your current ones stop working.',
    submitText: 'Create new codes',
    busyText: 'Creating…',
    icon: KeyRound,
    variant: 'default',
    path: '/users/@me/mfa/recovery-codes',
  },
} as const;

type IdentityAction = keyof typeof IDENTITY_ACTIONS;

function ConfirmIdentityForm({action, email, onClose, onChanged}: TwoFactorFormProps & {action: IdentityAction}) {
  const {path, ...copy} = IDENTITY_ACTIONS[action];
  const request = useRequest();
  const code = useOneTimeCode(request.isBusy);
  const [password, setPassword] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);

  if (recoveryCodes) {
    return <RecoveryCodes codes={recoveryCodes} email={email} onDone={onClose} />;
  }

  const submit = async (value = code.code) => {
    const ok = await request.send(async () => {
      const response = await network.fetch<MfaRecoveryCodes | {success: boolean}, typeof UserSchemas.mfaConfirm>(
        'POST',
        path,
        {password, code: value},
      );
      onChanged();

      if ('recoveryCodes' in response) {
        setRecoveryCodes(response.recoveryCodes);
      } else {
        toast.success('Two-factor authentication is off');
        onClose();
      }
    }, 'Something went wrong. Try again.');
    if (!ok) code.clear();
  };

  return (
    <FormDialogBody {...copy} onSubmit={submit} canSubmit={password !== '' && code.isComplete} busy={request.isBusy}>
      <div className="grid gap-2">
        <PasswordField
          value={password}
          onChange={value => {
            setPassword(value);
            request.clearError();
          }}
          disabled={request.isBusy}
        />
        {/* Also carries the server's answer (wrong password or code): the last field's line. */}
        <SecondFactorField
          code={code}
          error={request.error}
          onEdit={request.clearError}
          onComplete={value => password && submit(value)}
        />
      </div>
    </FormDialogBody>
  );
}

/**
 * The two-factor rows of the account page's Security section, for password accounts. Shown when
 * the instance offers it, or when the user already has it on (so they can still turn it off after
 * an admin disables the feature).
 */
export function TwoFactorRows({email}: {email: string}) {
  const {data: status, mutate} = useSWR<MfaStatus>('/users/@me/mfa');
  const [dialog, setDialog] = useState<'setup' | IdentityAction | null>(null);

  if (!status || (!status.available && !status.totpEnabled)) {
    return null;
  }

  const close = () => setDialog(null);
  const enabled = status.totpEnabled;
  const remaining = status.recoveryCodesRemaining;
  const lowOnCodes = remaining <= 2;

  return (
    <>
      <AccountRow
        title={
          <span className="flex items-center gap-2">
            Two-factor authentication
            {enabled && <Badge variant="success">On</Badge>}
          </span>
        }
        detail={
          enabled
            ? `Authenticator app${status.totpEnabledAt ? `, added ${formatDate(status.totpEnabledAt)}` : ''}`
            : 'Also asks for a code from your phone, so a leaked password alone can’t open your account.'
        }
        action={
          enabled ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="text-red-600 hover:bg-red-50 hover:text-red-700"
              onClick={() => setDialog('disable')}
            >
              Turn off
            </Button>
          ) : (
            <Button type="button" variant="outline" size="sm" onClick={() => setDialog('setup')}>
              Set up
            </Button>
          )
        }
      />
      {enabled && (
        <AccountRow
          title="Recovery codes"
          detail={
            <span className={cn(lowOnCodes && 'text-amber-700')}>
              {remaining === 0
                ? 'None left. Create new codes so losing your phone can’t lock you out.'
                : `${remaining} of ${TOTAL_RECOVERY_CODES} left${lowOnCodes ? '. Create new codes soon.' : ''}`}
            </span>
          }
          action={
            <Button type="button" variant="outline" size="sm" onClick={() => setDialog('regenerate')}>
              Create new codes
            </Button>
          }
        />
      )}

      <FormDialog open={dialog !== null} onClose={close}>
        {dialog === 'setup' ? (
          <SetupForm email={email} onClose={close} onChanged={() => void mutate()} />
        ) : (
          dialog && (
            <ConfirmIdentityForm action={dialog} email={email} onClose={close} onChanged={() => void mutate()} />
          )
        )}
      </FormDialog>
    </>
  );
}
