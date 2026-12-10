import {zodResolver} from '@hookform/resolvers/zod';
import {AuthenticationSchemas} from '@plunk/shared';
import {Button, Form, FormControl, FormField, FormItem, FormLabel, IconSpinner, Input} from '@plunk/ui';
import {NextSeo} from 'next-seo';
import Link from 'next/link';
import {useRouter} from 'next/router';
import React, {useRef, useState} from 'react';
import {useForm} from 'react-hook-form';
import type {z} from 'zod';

import {AuthFieldRow, authInputClassName, AuthLayout, switchLinkClassName} from '../../components/auth/AuthLayout';
import {OAuthButtons} from '../../components/auth/OAuthButtons';
import {FieldMessage} from '../../components/FieldMessage';
import {LegalConsent} from '../../components/LegalConsent';
import type {TurnstileHandle} from '../../components/Turnstile';
import {Turnstile} from '../../components/Turnstile';
import {useConfig} from '../../lib/hooks/useConfig';
import {useProjects} from '../../lib/hooks/useProject';
import {useUser} from '../../lib/hooks/useUser';
import {network} from '../../lib/network';

export default function Signup() {
  const {mutate: userMutate} = useUser();
  const {mutate: projectsMutate} = useProjects();
  const router = useRouter();

  const form = useForm<z.infer<typeof AuthenticationSchemas.signup>>({
    resolver: zodResolver(AuthenticationSchemas.signup),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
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

  async function onSubmit(values: z.infer<typeof AuthenticationSchemas.signup>) {
    if (turnstileSiteKey && !captchaToken) {
      setErrorMessage('Please complete the captcha check');
      return;
    }

    try {
      const response = await network.fetch<
        {
          success: boolean;
          data: {id: string; email: string} | string;
        },
        typeof AuthenticationSchemas.signup
      >('POST', '/auth/signup', {...values, captchaToken: captchaToken ?? undefined});

      if (!response.success) {
        const errorData = typeof response.data === 'string' ? response.data : 'Something went wrong';
        setErrorMessage(errorData);
        // The token was spent on this attempt, so the next one needs a fresh challenge
        turnstileRef.current?.reset();
      } else {
        setErrorMessage(null);

        await userMutate();
        await projectsMutate();

        await router.push('/projects/create');
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Something went wrong');
      turnstileRef.current?.reset();
    }
  }

  if (signupsDisabled) {
    return (
      <>
        <NextSeo title="Sign up" />
        <AuthLayout
          title="Signups are turned off"
          description="This Plunk instance doesn’t accept new accounts. Ask your administrator if you think this is a mistake."
        >
          <p className="text-center text-sm">
            <Link href="/auth/login" className={switchLinkClassName}>
              Back to log in
            </Link>
          </p>
        </AuthLayout>
      </>
    );
  }

  return (
    <>
      <NextSeo title="Sign up" />
      {/* The footer also covers the Google, GitHub and Authentik buttons, which create an account too. */}
      <AuthLayout title="Create your account" footer={<LegalConsent lead="By creating an account," />}>
        <OAuthButtons google={oauthConfig.google} github={oauthConfig.github} authentik={oauthConfig.authentik} />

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
                    <AuthFieldRow label={<FormLabel>Email</FormLabel>} />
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
                  <FormItem className="space-y-1.5">
                    <AuthFieldRow label={<FormLabel>Password</FormLabel>} />
                    <FormControl>
                      <Input
                        type="password"
                        autoComplete="new-password"
                        className={authInputClassName}
                        {...field}
                        onChange={e => {
                          field.onChange(e);
                          setErrorMessage(null);
                        }}
                        aria-invalid={!!fieldState.error || errorMessage !== null}
                      />
                    </FormControl>
                    {/* Also carries the server's answer (address taken, captcha), so every error on
                        this page appears under a field. */}
                    <FieldMessage
                      error={fieldState.error ? 'Use at least 6 characters' : errorMessage}
                      hint="At least 6 characters."
                    />
                  </FormItem>
                )}
              />
            </div>

            {turnstileSiteKey && (
              <div className="mt-3">
                <Turnstile ref={turnstileRef} siteKey={turnstileSiteKey} action="signup" onToken={setCaptchaToken} />
              </div>
            )}

            <Button type="submit" className="mt-3 h-10 w-full" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? (
                <>
                  <IconSpinner size="sm" />
                  Creating account...
                </>
              ) : (
                'Create account'
              )}
            </Button>
          </form>
        </Form>

        <p className="mt-6 text-center text-sm text-neutral-500">
          Already have an account?{' '}
          <Link href="/auth/login" className={switchLinkClassName}>
            Log in
          </Link>
        </p>
      </AuthLayout>
    </>
  );
}
