import {AuthenticationSchemas} from '@plunk/shared';
import {ErrorCode, type LoginMfaRequired} from '@plunk/types';
import {Input, Label} from '@plunk/ui';
import {ArrowLeft} from 'lucide-react';
import {NextSeo} from 'next-seo';
import Link from 'next/link';
import {useRouter} from 'next/router';
import React, {useState} from 'react';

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
import {useOneTimeCode} from '../../components/auth/useOneTimeCode';
import {FieldMessage} from '../../components/FieldMessage';
import {useConfig} from '../../lib/hooks/useConfig';
import {useProjects} from '../../lib/hooks/useProject';
import {useUser} from '../../lib/hooks/useUser';
import {ApiError, errorText, network} from '../../lib/network';

type LoginResponse = {success: true; data: {id: string; email: string}} | LoginMfaRequired;

/**
 * The second step of a password login, for accounts with two-factor authentication. The password
 * was already accepted; `challenge` proves it to POST /auth/login/mfa.
 */
function TwoFactorStep({
  challenge,
  onSuccess,
  onRestart,
}: {
  challenge: string;
  onSuccess: () => Promise<void>;
  /** Back to the password step, optionally explaining why. */
  onRestart: (message?: string) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const code = useOneTimeCode(submitting);
  const isTotp = code.mode === 'totp';

  async function submit(value = code.code) {
    setSubmitting(true);
    setError(null);
    try {
      await network.fetch<{success: true}, typeof AuthenticationSchemas.loginMfa>('POST', '/auth/login/mfa', {
        challenge,
        code: value,
      });
      await onSuccess();
    } catch (err) {
      if (err instanceof ApiError && err.code === ErrorCode.INVALID_CREDENTIALS) {
        setError(err.message);
        code.clear();
        return;
      }
      // Expired, or too many wrong codes for this attempt: the password has to be entered again.
      onRestart(errorText(err, 'Something went wrong. Log in again.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title={isTotp ? 'Two-factor authentication' : 'Use a recovery code'}
      description={
        isTotp
          ? 'Enter the 6-digit code from your authenticator app.'
          : 'Enter one of the recovery codes you saved when you set up two-factor authentication. Each code works once.'
      }
    >
      <form
        onSubmit={e => {
          e.preventDefault();
          if (code.isComplete && !submitting) void submit();
        }}
      >
        <Label htmlFor="mfa-code" className="sr-only">
          {isTotp ? 'Authentication code' : 'Recovery code'}
        </Label>
        <OneTimeCodeInput
          {...code.inputProps}
          id="mfa-code"
          onChange={value => {
            code.inputProps.onChange(value);
            setError(null);
          }}
          onComplete={value => void submit(value)}
          aria-invalid={error !== null}
          autoFocus
        />
        <FieldMessage error={error} className="mt-2 text-center" />
        <AuthSubmit busy={submitting} busyText="Checking code…" disabled={!code.isComplete}>
          Log in
        </AuthSubmit>

        <div className="mt-6 flex items-center justify-between text-sm">
          <button
            type="button"
            onClick={() => onRestart()}
            className={`inline-flex items-center gap-1.5 ${quietLinkClassName}`}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>
          <button
            type="button"
            onClick={() => {
              code.switchMode();
              setError(null);
            }}
            className={quietLinkClassName}
          >
            {isTotp ? 'Use a recovery code' : 'Use your authenticator app'}
          </button>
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

  const [step, setStep] = useState<'credentials' | 'reset' | {challenge: string}>('credentials');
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
              setStep({challenge: response.data.challenge});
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
