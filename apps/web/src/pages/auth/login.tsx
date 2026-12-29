import {AuthenticationSchemas} from '@plunk/shared';
import {ErrorCode, type LoginMfaRequired, type MfaMethod} from '@plunk/types';
import {cn, Input, Label} from '@plunk/ui';
import {ArrowLeft, Fingerprint} from 'lucide-react';
import {NextSeo} from '../../components/NextSeo';
import Link from 'next/link';
import {useRouter} from 'next/router';
import React, {useEffect, useRef, useState} from 'react';

import {
  authInputClassName,
  AuthLayout,
  AuthSubmit,
  quietLinkClassName,
  switchLinkClassName,
} from '../../components/auth/AuthLayout';
import {CredentialsForm} from '../../components/auth/CredentialsForm';
import {LegalConsent} from '../../components/auth/LegalConsent';
import {
  LastUsedBadge,
  OAuthButtons,
  rememberAuthMethod,
  useAuthProviders,
  useLastAuthMethod,
} from '../../components/auth/OAuthButtons';
import {OneTimeCodeInput} from '../../components/auth/OneTimeCodeInput';
import {PASSKEY_CANCELLED_HINT, SecondFactorLinks} from '../../components/auth/SecondFactorField';
import {useSecondFactor} from '../../components/auth/useSecondFactor';
import {FieldMessage} from '../../components/FieldMessage';
import {useConfig} from '../../lib/hooks/useConfig';
import {useProjects} from '../../lib/hooks/useProject';
import {useUser} from '../../lib/hooks/useUser';
import {ApiError, errorText, network} from '../../lib/network';
import {PasskeyCancelled, type PasskeyRequestOptions} from '../../lib/passkeys';

type LoginResponse = {success: true; data: {id: string; email: string}} | LoginMfaRequired;

const SECOND_STEP: Record<MfaMethod, {title: string; description: string; submit: string; busy: string}> = {
  passkey: {
    title: 'Two-factor authentication',
    description: 'Your browser asks for your fingerprint, face, device PIN or security key.',
    submit: 'Use passkey',
    busy: 'Waiting for your passkey…',
  },
  totp: {
    title: 'Two-factor authentication',
    description: 'Enter the 6-digit code from your authenticator app.',
    submit: 'Log in',
    busy: 'Checking code…',
  },
  recovery: {
    title: 'Use a recovery code',
    description:
      'Enter one of the recovery codes you saved when you set up two-factor authentication. Each code works once.',
    submit: 'Log in',
    busy: 'Checking code…',
  },
};

/**
 * The second step of a password login, for accounts with two-factor authentication. The password
 * was already accepted; `challenge` proves it to POST /auth/login/mfa.
 */
function TwoFactorStep({
  challenge,
  methods,
  onSuccess,
  onRestart,
}: {
  challenge: string;
  methods: MfaMethod[];
  onSuccess: () => Promise<void>;
  /** Back to the password step, optionally explaining why. */
  onRestart: (message?: string) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [cancelled, setCancelled] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const factor = useSecondFactor(submitting, methods);
  const submitRef = useRef<HTMLButtonElement>(null);
  const isPasskey = factor.method === 'passkey';
  const copy = SECOND_STEP[factor.method];
  const opened = useRef(false);

  // Nothing to type with a passkey, so Enter should ask for it: also again after it was closed.
  useEffect(() => {
    if (isPasskey && !submitting) submitRef.current?.focus();
  }, [isPasskey, submitting]);

  // With only a passkey there is nothing to choose, so its prompt opens by itself. Some browsers
  // refuse that without a click; the button is there for them, and for when the prompt is closed.
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    if (isPasskey && !methods.includes('totp')) void submit({automatic: true});
  });

  const clearMessages = () => {
    setError(null);
    setCancelled(false);
  };

  async function submit({typed, automatic = false}: {typed?: string; automatic?: boolean} = {}) {
    setSubmitting(true);
    clearMessages();
    try {
      const answer = await factor.answer(
        () =>
          network.fetch<PasskeyRequestOptions, typeof AuthenticationSchemas.loginMfaPasskey>(
            'POST',
            '/auth/login/mfa/passkey',
            {challenge},
          ),
        typed,
      );
      await network.fetch<{success: true}, typeof AuthenticationSchemas.loginMfa>('POST', '/auth/login/mfa', {
        challenge,
        ...answer,
      });
      await onSuccess();
    } catch (err) {
      if (err instanceof PasskeyCancelled) {
        setCancelled(!automatic);
        return;
      }
      // Only the API's other answers end the attempt; a browser that can't do it leaves the other methods.
      if (!(err instanceof ApiError) || err.code === ErrorCode.INVALID_CREDENTIALS) {
        setError(errorText(err, 'Something went wrong. Try again.'));
        factor.clear();
        return;
      }
      // Expired, or too many wrong codes for this attempt: the password has to be entered again.
      onRestart(errorText(err, 'Something went wrong. Log in again.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout title={copy.title} description={copy.description}>
      <form
        onSubmit={e => {
          e.preventDefault();
          if (factor.isComplete && !submitting) void submit();
        }}
      >
        {!isPasskey && (
          <>
            <Label htmlFor="mfa-code" className="sr-only">
              {factor.method === 'totp' ? 'Authentication code' : 'Recovery code'}
            </Label>
            <OneTimeCodeInput
              {...factor.inputProps}
              id="mfa-code"
              onChange={value => {
                factor.inputProps.onChange(value);
                clearMessages();
              }}
              onComplete={value => void submit({typed: value})}
              aria-invalid={error !== null}
              autoFocus
            />
            <FieldMessage error={error} className="mt-2 text-center" />
          </>
        )}
        <AuthSubmit ref={submitRef} busy={submitting} busyText={copy.busy} disabled={!factor.isComplete}>
          {isPasskey && <Fingerprint />}
          {copy.submit}
        </AuthSubmit>
        {isPasskey && (
          <FieldMessage
            error={error}
            hint={cancelled ? PASSKEY_CANCELLED_HINT : undefined}
            className="mt-2 text-center"
          />
        )}

        <div className={cn('flex items-start justify-between gap-4 text-sm', isPasskey ? 'mt-4' : 'mt-6')}>
          <button
            type="button"
            onClick={() => onRestart()}
            className={`inline-flex items-center gap-1.5 ${quietLinkClassName}`}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>
          <SecondFactorLinks factor={factor} disabled={submitting} onSwitch={clearMessages} />
        </div>
      </form>
    </AuthLayout>
  );
}

/** Asks for a reset link. The API answers the same whether or not the address has an account. */
function ResetPasswordStep({initialEmail, onBack}: {initialEmail: string; onBack: () => void}) {
  const [email, setEmail] = useState(initialEmail);
  const [status, setStatus] = useState<'idle' | 'loading' | 'sent' | 'invalid' | 'error'>('idle');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!AuthenticationSchemas.requestPasswordReset.safeParse({email}).success) {
      setStatus('invalid');
      return;
    }
    setStatus('loading');
    try {
      const response = await network.fetch<{success: boolean}, typeof AuthenticationSchemas.requestPasswordReset>(
        'POST',
        '/auth/request-password-reset',
        {email},
      );
      setStatus(response.success ? 'sent' : 'error');
    } catch {
      setStatus('error');
    }
  }

  const back = (
    <div className="mt-6 flex justify-center">
      <button
        type="button"
        onClick={onBack}
        className={`inline-flex items-center gap-1.5 text-sm ${quietLinkClassName}`}
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to log in
      </button>
    </div>
  );

  if (status === 'sent') {
    return (
      <AuthLayout
        title="Check your email"
        description={
          <>
            If <span className="font-medium text-neutral-900">{email}</span> has a Plunk account, a link to set a new
            password is on its way.
          </>
        }
      >
        {back}
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Reset your password" description="We’ll email you a link to set a new one.">
      <form noValidate onSubmit={e => void submit(e)}>
        <Label htmlFor="reset-email" className="mb-1.5 block">
          Email
        </Label>
        <Input
          id="reset-email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          value={email}
          onChange={e => {
            setEmail(e.target.value);
            setStatus('idle');
          }}
          className={authInputClassName}
          aria-invalid={status === 'invalid' || status === 'error'}
          autoFocus
        />
        <div className="mt-1.5">
          <FieldMessage
            error={
              status === 'invalid'
                ? 'Enter a valid email address'
                : status === 'error'
                  ? 'Something went wrong. Try again.'
                  : null
            }
          />
        </div>
        <AuthSubmit busy={status === 'loading'} busyText="Sending…">
          Send reset link
        </AuthSubmit>
        {back}
      </form>
    </AuthLayout>
  );
}

export default function Login() {
  const {mutate: userMutate} = useUser();
  const {mutate: projectsMutate} = useProjects();
  const {data: config} = useConfig();
  const router = useRouter();
  const lastUsed = useLastAuthMethod();
  const hasProviders = useAuthProviders().length > 0;

  const [step, setStep] = useState<'credentials' | 'reset' | LoginMfaRequired['data']>('credentials');
  // Both outlive the credentials step, which the others replace.
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  // A provider sign-in that failed comes back here with the reason in the address
  const providerMessage = typeof router.query.message === 'string' ? router.query.message : null;

  async function completeLogin() {
    rememberAuthMethod('email');
    await userMutate();
    await projectsMutate();
    await router.push('/');
  }

  if (typeof step === 'object') {
    return (
      <>
        <NextSeo title="Log in" />
        <TwoFactorStep
          challenge={step.challenge}
          methods={step.methods}
          onSuccess={completeLogin}
          onRestart={reason => {
            setMessage(reason ?? null);
            setStep('credentials');
          }}
        />
      </>
    );
  }

  if (step === 'reset') {
    return (
      <>
        <NextSeo title="Reset password" />
        <ResetPasswordStep initialEmail={email} onBack={() => setStep('credentials')} />
      </>
    );
  }

  return (
    <>
      <NextSeo title="Log in" />
      <AuthLayout
        title="Log in to Plunk"
        footer={
          // Continuing with Google, GitHub or Authentik here creates an account for a new user, who
          // never sees the signup page.
          hasProviders && (
            <LegalConsent lead="New here? Continuing with Google, GitHub or Authentik creates an account, and" />
          )
        }
      >
        <OAuthButtons lastUsed={lastUsed} />
        <CredentialsForm
          action="login"
          initialEmail={email}
          message={message ?? providerMessage}
          emailAccessory={lastUsed === 'email' && <LastUsedBadge />}
          onForgotPassword={typed => {
            setEmail(typed);
            setMessage(null);
            setStep('reset');
          }}
          onSubmit={async values => {
            const response = await network.fetch<LoginResponse, typeof AuthenticationSchemas.login>(
              'POST',
              '/auth/login',
              values,
            );
            if (response.success === 'mfa') {
              setEmail(values.email);
              setStep(response.data);
            } else {
              await completeLogin();
            }
          }}
        />

        {!config?.features.signup.signupsDisabled && (
          <p className="mt-6 text-center text-sm text-neutral-500">
            No account yet?{' '}
            <Link href="/auth/signup" className={switchLinkClassName}>
              Sign up
            </Link>
          </p>
        )}
      </AuthLayout>
    </>
  );
}
