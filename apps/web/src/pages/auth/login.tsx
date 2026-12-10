import {zodResolver} from '@hookform/resolvers/zod';
import {AuthenticationSchemas} from '@plunk/shared';
import type {LoginMfaRequired} from '@plunk/types';
import {Button, Form, FormControl, FormField, FormItem, FormLabel, IconSpinner, Input, Label} from '@plunk/ui';
import {ArrowLeft} from 'lucide-react';
import {NextSeo} from 'next-seo';
import Link from 'next/link';
import {useRouter} from 'next/router';
import React, {useEffect, useRef, useState} from 'react';
import {useForm} from 'react-hook-form';
import type {z} from 'zod';

import {
  AuthFieldRow,
  authInputClassName,
  AuthLayout,
  quietLinkClassName,
  switchLinkClassName,
} from '../../components/auth/AuthLayout';
import {LastUsedBadge, OAuthButtons, rememberAuthMethod, useLastAuthMethod} from '../../components/auth/OAuthButtons';
import {FieldMessage} from '../../components/FieldMessage';
import {LegalConsent} from '../../components/LegalConsent';
import type {OneTimeCodeMode} from '../../components/OneTimeCodeInput';
import {OneTimeCodeInput, oneTimeCodeLength} from '../../components/OneTimeCodeInput';
import type {TurnstileHandle} from '../../components/Turnstile';
import {Turnstile} from '../../components/Turnstile';
import {useConfig} from '../../lib/hooks/useConfig';
import {useProjects} from '../../lib/hooks/useProject';
import {useUser} from '../../lib/hooks/useUser';
import {network} from '../../lib/network';

type LoginResponse = {success: boolean; data: {id: string; email: string} | string} | LoginMfaRequired;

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
  const [mode, setMode] = useState<OneTimeCodeMode>('totp');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const complete = code.length === oneTimeCodeLength(mode);

  // The field is disabled while a code is checked, so refocus it once it is usable again: a wrong
  // code can then be retyped straight away.
  useEffect(() => {
    if (!submitting) inputRef.current?.focus();
  }, [submitting]);

  async function submit(value = code) {
    if (submitting) return;

    setSubmitting(true);
    setError(null);
    try {
      const response = await network.fetch<
        {success: boolean; data: {id: string; email: string} | string},
        typeof AuthenticationSchemas.loginMfa
      >('POST', '/auth/login/mfa', {challenge, code: value});

      if (response.success) {
        await onSuccess();
        return;
      }

      setError(typeof response.data === 'string' ? response.data : 'That code didn’t work. Try again.');
      setCode('');
    } catch (err) {
      // Expired, or too many wrong codes for this attempt: the password has to be entered again.
      onRestart(err instanceof Error ? err.message : 'Something went wrong. Log in again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title={mode === 'totp' ? 'Two-factor authentication' : 'Use a recovery code'}
      description={
        mode === 'totp'
          ? 'Enter the 6-digit code from your authenticator app.'
          : 'Enter one of the recovery codes you saved when you set up two-factor authentication. Each code works once.'
      }
    >
      <form
        onSubmit={e => {
          e.preventDefault();
          if (complete) void submit();
        }}
      >
        <Label htmlFor="mfa-code" className="sr-only">
          {mode === 'totp' ? 'Authentication code' : 'Recovery code'}
        </Label>
        <OneTimeCodeInput
          ref={inputRef}
          id="mfa-code"
          mode={mode}
          value={code}
          onChange={value => {
            setCode(value);
            setError(null);
          }}
          onComplete={value => void submit(value)}
          disabled={submitting}
          aria-invalid={error !== null}
          autoFocus
        />
        <FieldMessage error={error} className="mt-2 text-center" />
        <Button type="submit" className="mt-3 h-10 w-full" disabled={!complete || submitting}>
          {submitting ? (
            <>
              <IconSpinner size="sm" />
              Checking code…
            </>
          ) : (
            'Log in'
          )}
        </Button>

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
              setMode(mode === 'totp' ? 'recovery' : 'totp');
              setCode('');
              setError(null);
              inputRef.current?.focus();
            }}
            className={quietLinkClassName}
          >
            {mode === 'totp' ? 'Use a recovery code' : 'Use your authenticator app'}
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
        <Button type="submit" className="mt-3 h-10 w-full" disabled={status === 'loading'}>
          {status === 'loading' ? (
            <>
              <IconSpinner size="sm" />
              Sending...
            </>
          ) : (
            'Send reset link'
          )}
        </Button>
        {back}
      </form>
    </AuthLayout>
  );
}

export default function Login() {
  const {mutate: userMutate} = useUser();
  const {mutate: projectsMutate} = useProjects();
  const router = useRouter();

  const form = useForm<z.infer<typeof AuthenticationSchemas.login>>({
    resolver: zodResolver(AuthenticationSchemas.login),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const lastUsed = useLastAuthMethod();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const {data: config} = useConfig();
  const oauthConfig = {
    github: config?.features.authProviders.github ?? false,
    google: config?.features.authProviders.google ?? false,
    authentik: config?.features.authProviders.authentik ?? false,
  };
  const signupsDisabled = config?.features.signup.signupsDisabled ?? false;
  const turnstileSiteKey = config?.features.captcha.turnstileSiteKey ?? null;
  const turnstileRef = useRef<TurnstileHandle>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [mfaChallenge, setMfaChallenge] = useState<string | null>(null);

  // A provider sign-in that failed comes back here with the reason in the address
  const providerMessage =
    typeof router.query.message === 'string' && router.query.message ? router.query.message : null;
  const shownError = errorMessage ?? providerMessage;

  async function completeLogin() {
    setErrorMessage(null);
    rememberAuthMethod('email');

    await userMutate();
    await projectsMutate();

    await router.push('/');
  }

  async function onSubmit(values: z.infer<typeof AuthenticationSchemas.login>) {
    if (turnstileSiteKey && !captchaToken) {
      setErrorMessage('Please complete the captcha check');
      return;
    }

    try {
      const response = await network.fetch<LoginResponse, typeof AuthenticationSchemas.login>('POST', '/auth/login', {
        ...values,
        captchaToken: captchaToken ?? undefined,
      });

      if (response.success === 'mfa') {
        setErrorMessage(null);
        setMfaChallenge(response.data.challenge);
      } else if (!response.success) {
        setErrorMessage(typeof response.data === 'string' ? response.data : 'Email or password is incorrect');
        // The token was spent on this attempt, so the next one needs a fresh challenge
        turnstileRef.current?.reset();
      } else {
        await completeLogin();
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Something went wrong');
      turnstileRef.current?.reset();
    }
  }

  if (mfaChallenge) {
    return (
      <>
        <NextSeo title="Log in" />
        <TwoFactorStep
          challenge={mfaChallenge}
          onSuccess={completeLogin}
          onRestart={message => {
            setMfaChallenge(null);
            setErrorMessage(message ?? null);
            form.resetField('password');
            // The captcha token was spent on the password step
            setCaptchaToken(null);
          }}
        />
      </>
    );
  }

  if (resetting) {
    return (
      <>
        <NextSeo title="Reset password" />
        <ResetPasswordStep initialEmail={form.getValues('email')} onBack={() => setResetting(false)} />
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
          (oauthConfig.github || oauthConfig.google || oauthConfig.authentik) && (
            <LegalConsent lead="New here? Continuing with Google, GitHub or Authentik creates an account, and" />
          )
        }
      >
        <OAuthButtons
          google={oauthConfig.google}
          github={oauthConfig.github}
          authentik={oauthConfig.authentik}
          lastUsed={lastUsed}
        />

        <Form {...form}>
          <form
            noValidate
            onSubmit={e => {
              e.preventDefault();
              void form.handleSubmit(onSubmit)(e);
            }}
          >
            <div className="grid gap-2">
              <FormField
                control={form.control}
                name="email"
                render={({field, fieldState}) => (
                  <FormItem className="space-y-1.5">
                    <AuthFieldRow
                      label={<FormLabel>Email</FormLabel>}
                      accessory={lastUsed === 'email' && <LastUsedBadge />}
                    />
                    <FormControl>
                      <Input
                        type="email"
                        autoComplete="email"
                        placeholder="you@company.com"
                        className={authInputClassName}
                        autoFocus
                        {...field}
                        onChange={e => {
                          field.onChange(e);
                          setErrorMessage(null);
                        }}
                        aria-invalid={!!fieldState.error}
                      />
                    </FormControl>
                    <FieldMessage error={fieldState.error && 'Enter a valid email address'} />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="password"
                render={({field, fieldState}) => (
                  <FormItem className="relative space-y-1.5">
                    <AuthFieldRow label={<FormLabel>Password</FormLabel>} />
                    <FormControl>
                      <Input
                        type="password"
                        autoComplete="current-password"
                        className={authInputClassName}
                        {...field}
                        onChange={e => {
                          field.onChange(e);
                          setErrorMessage(null);
                        }}
                        aria-invalid={!!fieldState.error || errorMessage !== null}
                      />
                    </FormControl>
                    {/* Sits in the label row but comes after the field in the markup, so Tab goes from
                        the email straight to the password and only then to this link. */}
                    <button
                      type="button"
                      className={`absolute top-0 right-0 inline-flex h-5 items-center text-[13px] ${quietLinkClassName}`}
                      onClick={() => setResetting(true)}
                    >
                      Forgot password?
                    </button>
                    {/* Also carries the server's answer (wrong password, captcha), so every error
                        on this page appears under a field. */}
                    <FieldMessage
                      error={
                        fieldState.error ? (field.value ? 'At least 6 characters' : 'Enter your password') : shownError
                      }
                    />
                  </FormItem>
                )}
              />
            </div>

            {turnstileSiteKey && (
              <div className="mt-3">
                <Turnstile ref={turnstileRef} siteKey={turnstileSiteKey} action="login" onToken={setCaptchaToken} />
              </div>
            )}

            <Button type="submit" className="mt-3 h-10 w-full" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? (
                <>
                  <IconSpinner size="sm" />
                  Logging in...
                </>
              ) : (
                'Log in'
              )}
            </Button>
          </form>
        </Form>

        {!signupsDisabled && (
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
