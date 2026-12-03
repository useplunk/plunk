import type {UserSchemas} from '@plunk/shared';
import type {MfaRecoveryCodes, MfaStatus, MfaTotpSetup} from '@plunk/types';
import {Badge, Button, Checkbox, cn, Dialog, DialogContent, IconSpinner, Input, Label} from '@plunk/ui';
import type {LucideIcon} from 'lucide-react';
import {Check, Copy, Download, ExternalLink, KeyRound, LockKeyhole, ShieldCheck, ShieldOff} from 'lucide-react';
import {QRCodeSVG} from 'qrcode.react';
import {useEffect, useId, useRef, useState} from 'react';
import {toast} from 'sonner';
import useSWR from 'swr';

import {network} from '../lib/network';

import {AccountDialogShell, accountDialogClass, accountFieldClass, AccountRow} from './AccountSection';
import {quietLinkClassName} from './auth/AuthLayout';
import {FieldMessage} from './FieldMessage';
import type {OneTimeCodeMode} from './OneTimeCodeInput';
import {OneTimeCodeInput, oneTimeCodeLength} from './OneTimeCodeInput';

const TOTAL_RECOVERY_CODES = 10;

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

// ---------------------------------------------------------------------------
// Shared pieces
// ---------------------------------------------------------------------------

function useCopy() {
  const [copied, setCopied] = useState(false);

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Couldn’t copy. Select the text and copy it yourself.');
    }
  };

  return {copied, copy};
}

/** The base32 secret in groups of four, as authenticator apps show it. */
function groupSecret(secret: string): string {
  return secret.match(/.{1,4}/g)?.join(' ') ?? secret;
}

const codeActionClass =
  'flex flex-1 items-center justify-center gap-2 py-2.5 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-100 hover:text-neutral-900 focus-visible:bg-neutral-50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset';

/** The codes, a copy and a download, and an acknowledgement before the dialog can close. */
function RecoveryCodesStep({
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
      `Created ${new Date().toLocaleString()}`,
      '',
      ...codes,
      '',
      'Each code logs you in once if you lose access to your authenticator app.',
      'Creating new codes makes these stop working.',
      '',
    ].join('\n');

    const url = URL.createObjectURL(new Blob([body], {type: 'text/plain'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'plunk-recovery-codes.txt';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AccountDialogShell
      icon={KeyRound}
      step={step}
      title="Save your recovery codes"
      description="If you lose your phone, each code lets you log in once. This is the only time they’re shown."
      footer={
        <Button type="button" onClick={onDone} disabled={!saved} className="w-full sm:w-auto">
          Done
        </Button>
      }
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
    </AccountDialogShell>
  );
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

function SetupDialog({
  open,
  onOpenChange,
  email,
  onEnabled,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  email: string;
  onEnabled: () => void;
}) {
  const [password, setPassword] = useState('');
  const [setup, setSetup] = useState<MfaTotpSetup | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const {copied, copy} = useCopy();
  const passwordId = useId();
  const codeId = useId();
  const codeRef = useRef<HTMLInputElement>(null);

  // The code field is disabled while a code is checked, so autoFocus can't do this: focus it
  // whenever it becomes usable, so a wrong code can be retyped straight away.
  useEffect(() => {
    if (setup && !submitting) codeRef.current?.focus();
  }, [setup, submitting]);

  // Closing throws away everything shown, so the next attempt asks for the password again and gets
  // a fresh secret.
  useEffect(() => {
    if (!open) {
      setPassword('');
      setSetup(null);
      setCode('');
      setError(null);
      setRecoveryCodes(null);
    }
  }, [open]);

  const start = async () => {
    if (password === '' || submitting) return;

    setSubmitting(true);
    setError(null);
    try {
      setSetup(
        await network.fetch<MfaTotpSetup, typeof UserSchemas.mfaTotpStart>('POST', '/users/@me/mfa/totp', {
          password,
        }),
      );
      setPassword('');
    } catch (err) {
      setError(errorMessage(err, 'Couldn’t start setup. Try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  const verify = async (value = code) => {
    if (value.length !== oneTimeCodeLength('totp') || submitting) return;

    setSubmitting(true);
    setError(null);
    try {
      const {recoveryCodes} = await network.fetch<MfaRecoveryCodes, typeof UserSchemas.mfaTotpVerify>(
        'POST',
        '/users/@me/mfa/totp/verify',
        {code: value},
      );
      setRecoveryCodes(recoveryCodes);
      onEnabled();
    } catch (err) {
      setError(errorMessage(err, 'That code didn’t work. Try the newest one.'));
      setCode('');
    } finally {
      setSubmitting(false);
    }
  };

  const showingCodes = recoveryCodes !== null;

  const footer = (canSubmit: boolean) => (
    <>
      <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
        Cancel
      </Button>
      <Button type="submit" disabled={!canSubmit || submitting}>
        {submitting && <IconSpinner size="sm" className="border-white/30 border-t-white" />}
        {submitting ? 'Checking…' : 'Continue'}
      </Button>
    </>
  );

  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        // Once 2FA is on, the codes must be acknowledged: they are never shown again.
        if (!next && (showingCodes || submitting)) return;
        onOpenChange(next);
      }}
    >
      <DialogContent showCloseButton={false} className={accountDialogClass}>
        {showingCodes ? (
          <RecoveryCodesStep
            codes={recoveryCodes}
            email={email}
            step="Step 3 of 3"
            onDone={() => onOpenChange(false)}
          />
        ) : setup ? (
          <AccountDialogShell
            icon={ShieldCheck}
            step="Step 2 of 3"
            title="Connect an authenticator app"
            description="Scan the QR code with an app like 1Password, Google Authenticator or Authy."
            onSubmit={() => void verify()}
            footer={footer(code.length === oneTimeCodeLength('totp'))}
          >
            <div className="flex flex-col items-center rounded-xl border border-neutral-200/80 bg-neutral-50 px-5 pt-6 pb-4">
              <div className="rounded-lg bg-white p-3 shadow-[0_1px_2px_rgba(0,0,0,0.05)] ring-1 ring-neutral-200">
                <QRCodeSVG
                  value={setup.uri}
                  size={152}
                  level="M"
                  marginSize={0}
                  title="QR code for your authenticator app"
                />
              </div>

              {/* On a phone the authenticator is on the same device, so there is nothing to
                  scan with. Authenticator apps register otpauth:// links instead. */}
              <Button asChild variant="outline" size="sm" className="mt-4 bg-white sm:hidden">
                <a href={setup.uri}>
                  <ExternalLink className="h-4 w-4" />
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
                ref={codeRef}
                id={codeId}
                mode="totp"
                className="mt-3"
                value={code}
                onChange={value => {
                  setCode(value);
                  setError(null);
                }}
                onComplete={value => void verify(value)}
                disabled={submitting}
                aria-invalid={error !== null}
              />
              <FieldMessage error={error} className="mt-2 text-center" />
            </div>
          </AccountDialogShell>
        ) : (
          <AccountDialogShell
            icon={LockKeyhole}
            step="Step 1 of 3"
            title="Confirm it’s you"
            description="Enter your password to set up two-factor authentication."
            onSubmit={() => void start()}
            footer={footer(password !== '')}
          >
            <div className="space-y-1.5">
              <Label htmlFor={passwordId} className="flex h-5 items-center">
                Password
              </Label>
              <Input
                id={passwordId}
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={event => {
                  setPassword(event.target.value);
                  setError(null);
                }}
                disabled={submitting}
                aria-invalid={error !== null}
                className={accountFieldClass}
                autoFocus
              />
              <FieldMessage error={error} />
            </div>
          </AccountDialogShell>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Turn off / new recovery codes
// ---------------------------------------------------------------------------

type ConfirmAction = 'disable' | 'regenerate';

const CONFIRM_COPY: Record<
  ConfirmAction,
  {title: string; description: string; submit: string; pending: string; icon: LucideIcon}
> = {
  disable: {
    title: 'Turn off two-factor authentication?',
    description: 'Logging in will only need your password. Your authenticator app and recovery codes stop working.',
    submit: 'Turn off',
    pending: 'Turning off…',
    icon: ShieldOff,
  },
  regenerate: {
    title: 'Create new recovery codes?',
    description: 'You get 10 new codes, and your current ones stop working.',
    submit: 'Create new codes',
    pending: 'Creating…',
    icon: KeyRound,
  },
};

function ConfirmIdentityDialog({
  action,
  onClose,
  email,
  onChanged,
}: {
  action: ConfirmAction | null;
  onClose: () => void;
  email: string;
  onChanged: () => void;
}) {
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [codeMode, setCodeMode] = useState<OneTimeCodeMode>('totp');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const passwordId = useId();
  const codeId = useId();
  const codeRef = useRef<HTMLInputElement>(null);

  // Keep the last action while the dialog animates out, so its copy doesn't vanish mid-fade.
  const [shown, setShown] = useState<ConfirmAction>('disable');
  useEffect(() => {
    if (action) {
      setShown(action);
    } else {
      setPassword('');
      setCode('');
      setCodeMode('totp');
      setError(null);
      setRecoveryCodes(null);
    }
  }, [action]);

  // The field is disabled while the answer is checked, so a wrong code can only be retyped once
  // it is usable again: focus it then, rather than letting focus fall back to the dialog.
  useEffect(() => {
    if (error && !submitting) codeRef.current?.focus();
  }, [error, submitting]);

  const copy = CONFIRM_COPY[shown];
  const codeComplete = code.length === oneTimeCodeLength(codeMode);

  const submit = async (value = code) => {
    if (!password || value.length !== oneTimeCodeLength(codeMode) || submitting) return;

    setSubmitting(true);
    setError(null);
    try {
      const path = shown === 'disable' ? '/users/@me/mfa/disable' : '/users/@me/mfa/recovery-codes';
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
    } catch (err) {
      setError(errorMessage(err, 'Something went wrong. Try again.'));
      setCode('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={action !== null}
      onOpenChange={next => {
        if (!next && (recoveryCodes || submitting)) return;
        if (!next) onClose();
      }}
    >
      <DialogContent showCloseButton={false} className={accountDialogClass}>
        {recoveryCodes ? (
          <RecoveryCodesStep codes={recoveryCodes} email={email} onDone={onClose} />
        ) : (
          <AccountDialogShell
            icon={copy.icon}
            tone={shown === 'disable' ? 'destructive' : 'default'}
            title={copy.title}
            description={copy.description}
            onSubmit={() => void submit()}
            footer={
              <>
                <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant={shown === 'disable' ? 'destructive' : 'default'}
                  disabled={!password || !codeComplete || submitting}
                >
                  {submitting && <IconSpinner size="sm" className="border-white/30 border-t-white" />}
                  {submitting ? copy.pending : copy.submit}
                </Button>
              </>
            }
          >
            <div className="grid gap-2">
              <div className="space-y-1.5">
                <Label htmlFor={passwordId} className="flex h-5 items-center">
                  Password
                </Label>
                <Input
                  id={passwordId}
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={event => {
                    setPassword(event.target.value);
                    setError(null);
                  }}
                  disabled={submitting}
                  autoFocus
                />
                <FieldMessage />
              </div>
              <div className="space-y-1.5">
                <div className="flex h-5 items-center justify-between gap-3">
                  <Label htmlFor={codeId}>{codeMode === 'totp' ? 'Code from your app' : 'Recovery code'}</Label>
                  <button
                    type="button"
                    className={cn('text-[13px]', quietLinkClassName)}
                    onClick={() => {
                      setCodeMode(codeMode === 'totp' ? 'recovery' : 'totp');
                      setCode('');
                      setError(null);
                      codeRef.current?.focus();
                    }}
                  >
                    {codeMode === 'totp' ? 'Use a recovery code' : 'Use your app'}
                  </button>
                </div>
                <OneTimeCodeInput
                  ref={codeRef}
                  id={codeId}
                  mode={codeMode}
                  value={code}
                  onChange={value => {
                    setCode(value);
                    setError(null);
                  }}
                  onComplete={value => void submit(value)}
                  disabled={submitting}
                  aria-invalid={error !== null}
                />
                {/* Also carries the server's answer (wrong password or code): the last field's line. */}
                <FieldMessage error={error} />
              </div>
            </div>
          </AccountDialogShell>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Section
// ---------------------------------------------------------------------------

/**
 * The two-factor rows of the account page's Security section, for password accounts. Shown when
 * the instance offers it, or when the user already has it on (so they can still turn it off after
 * an admin disables the feature).
 */
export function TwoFactorRows({email}: {email: string}) {
  const {data: status, mutate} = useSWR<MfaStatus>('/users/@me/mfa');
  const [setupOpen, setSetupOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);

  if (!status || (!status.available && !status.totpEnabled)) {
    return null;
  }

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
            ? `Authenticator app${
                status.totpEnabledAt
                  ? `, added ${new Date(status.totpEnabledAt).toLocaleDateString(undefined, {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}`
                  : ''
              }`
            : 'Also asks for a code from your phone, so a leaked password alone can’t open your account.'
        }
        action={
          enabled ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="text-red-600 hover:bg-red-50 hover:text-red-700"
              onClick={() => setConfirmAction('disable')}
            >
              Turn off
            </Button>
          ) : (
            <Button type="button" variant="outline" size="sm" onClick={() => setSetupOpen(true)}>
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
            <Button type="button" variant="outline" size="sm" onClick={() => setConfirmAction('regenerate')}>
              Create new codes
            </Button>
          }
        />
      )}

      <SetupDialog open={setupOpen} onOpenChange={setSetupOpen} email={email} onEnabled={() => void mutate()} />
      <ConfirmIdentityDialog
        action={confirmAction}
        onClose={() => setConfirmAction(null)}
        email={email}
        onChanged={() => void mutate()}
      />
    </>
  );
}
