import {zodResolver} from '@hookform/resolvers/zod';
import {AuthenticationSchemas} from '@plunk/shared';
import {Button, Form, FormControl, FormField, FormItem, FormLabel, IconSpinner, Input} from '@plunk/ui';
import {NextSeo} from 'next-seo';
import Link from 'next/link';
import {useRouter} from 'next/router';
import React, {useState, useSyncExternalStore} from 'react';
import {useForm} from 'react-hook-form';
import type {z} from 'zod';

import {AuthFieldRow, authInputClassName, AuthLayout, switchLinkClassName} from '../../components/auth/AuthLayout';
import {FieldMessage} from '../../components/FieldMessage';
import {network} from '../../lib/network';

type ResetValues = z.infer<typeof AuthenticationSchemas.resetPassword>;

/** The form behind the link in a password-reset email. */
function NewPasswordForm({token, onDone}: {token: string; onDone: () => void}) {
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const form = useForm<ResetValues>({
    resolver: zodResolver(AuthenticationSchemas.resetPassword),
    defaultValues: {token, newPassword: ''},
  });

  async function onSubmit(values: ResetValues) {
    try {
      const response = await network.fetch<{success: boolean}, typeof AuthenticationSchemas.resetPassword>(
        'POST',
        '/auth/reset-password',
        values,
      );
      if (response.success) {
        onDone();
      } else {
        setErrorMessage('This link has expired. Request a new one from the log in page.');
      }
    } catch (error) {
      // The API's message for a spent or expired link says "token", which means nothing to people.
      const message = error instanceof Error ? error.message : '';
      setErrorMessage(
        /token/i.test(message)
          ? 'This link has expired. Request a new one from the log in page.'
          : message || 'Something went wrong. Try again.',
      );
    }
  }

  return (
    <AuthLayout title="Set a new password" description="Choose a new password for your Plunk account.">
      <Form {...form}>
        <form
          noValidate
          onSubmit={e => {
            e.preventDefault();
            void form.handleSubmit(onSubmit)(e);
          }}
        >
          <FormField
            control={form.control}
            name="newPassword"
            render={({field, fieldState}) => (
              <FormItem className="space-y-1.5">
                <AuthFieldRow label={<FormLabel>New password</FormLabel>} />
                <FormControl>
                  <Input
                    type="password"
                    autoComplete="new-password"
                    className={authInputClassName}
                    autoFocus
                    {...field}
                    onChange={e => {
                      field.onChange(e);
                      setErrorMessage(null);
                    }}
                    aria-invalid={!!fieldState.error || errorMessage !== null}
                  />
                </FormControl>
                <FieldMessage
                  error={fieldState.error ? 'Use at least 6 characters' : errorMessage}
                  hint="At least 6 characters."
                />
              </FormItem>
            )}
          />

          <Button type="submit" className="mt-3 h-10 w-full" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? (
              <>
                <IconSpinner size="sm" />
                Saving…
              </>
            ) : (
              'Save new password'
            )}
          </Button>
        </form>
      </Form>

      <p className="mt-6 text-center text-sm text-neutral-500">
        Remembered it?{' '}
        <Link href="/auth/login" className={switchLinkClassName}>
          Log in
        </Link>
      </p>
    </AuthLayout>
  );
}

const noSubscription = () => () => {};

export default function ResetPassword() {
  const router = useRouter();
  const token = typeof router.query.token === 'string' ? router.query.token : null;
  const [done, setDone] = useState(false);

  // False on the server and during hydration, true after. Without it the first browser frame
  // differs from the server HTML when the URL has no query (the router is ready at once then).
  const hydrated = useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );

  // The query is empty until the router is ready, so don't call the link broken before then.
  if (!hydrated || !router.isReady) {
    return <NextSeo title="Reset password" />;
  }

  return (
    <>
      <NextSeo title="Reset password" />
      {done ? (
        <AuthLayout title="Password updated" description="Log in with your new password.">
          <Button asChild className="h-10 w-full">
            <Link href="/auth/login">Continue to log in</Link>
          </Button>
        </AuthLayout>
      ) : token ? (
        <NewPasswordForm token={token} onDone={() => setDone(true)} />
      ) : (
        <AuthLayout
          title="This link doesn’t work"
          description="It may be incomplete or already used. Request a new one with “Forgot password?” on the log in page."
        >
          <Button asChild className="h-10 w-full">
            <Link href="/auth/login">Go to log in</Link>
          </Button>
        </AuthLayout>
      )}
    </>
  );
}
