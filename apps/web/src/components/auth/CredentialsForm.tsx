import {zodResolver} from '@hookform/resolvers/zod';
import {AuthenticationSchemas} from '@plunk/shared';
import {Form, FormControl, FormField, FormItem, FormLabel, Input} from '@plunk/ui';
import {type ReactNode, useRef, useState} from 'react';
import {useForm} from 'react-hook-form';
import type {z} from 'zod';

import {useConfig} from '../../lib/hooks/useConfig';
import {errorText} from '../../lib/network';
import {FieldMessage} from '../FieldMessage';

import {AuthFieldRow, authInputClassName, AuthSubmit, PASSWORD_HINT, quietLinkClassName} from './AuthLayout';
import {Turnstile, type TurnstileHandle} from './Turnstile';

type Credentials = z.infer<typeof AuthenticationSchemas.login>;

const COPY = {
  login: {submit: 'Log in', busy: 'Logging in…', autoComplete: 'current-password', hint: undefined},
  signup: {submit: 'Create account', busy: 'Creating account…', autoComplete: 'new-password', hint: PASSWORD_HINT},
} as const;

/** Email, password and, when the instance has one, the captcha. */
export function CredentialsForm({
  action,
  initialEmail = '',
  message = null,
  emailAccessory,
  onForgotPassword,
  onSubmit,
}: {
  action: 'login' | 'signup';
  initialEmail?: string;
  /** Why the person is (back) at this form, shown until they try again. */
  message?: string | null;
  emailAccessory?: ReactNode;
  onForgotPassword?: (email: string) => void;
  /** Throws when the API refuses; the reason is shown under the password. */
  onSubmit: (credentials: Credentials) => Promise<void>;
}) {
  const copy = COPY[action];
  const {data: config} = useConfig();
  const turnstileSiteKey = config?.features.captcha.turnstileSiteKey;
  const turnstileRef = useRef<TurnstileHandle>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const form = useForm<Credentials>({
    resolver: zodResolver(AuthenticationSchemas[action]),
    defaultValues: {email: initialEmail, password: ''},
  });

  const submit = async (values: Credentials) => {
    if (turnstileSiteKey && !captchaToken) {
      setErrorMessage('Please complete the captcha check');
      return;
    }

    try {
      await onSubmit({...values, captchaToken: captchaToken ?? undefined});
    } catch (error) {
      setErrorMessage(errorText(error, 'Something went wrong'));
      // The captcha token was spent on this attempt, so the next one needs a fresh challenge
      turnstileRef.current?.reset();
    }
  };

  return (
    <Form {...form}>
      <form noValidate onSubmit={e => void form.handleSubmit(submit)(e)}>
        <div className="grid gap-2">
          <FormField
            control={form.control}
            name="email"
            render={({field, fieldState}) => (
              <FormItem className="space-y-1.5">
                <AuthFieldRow label={<FormLabel>Email</FormLabel>} accessory={emailAccessory} />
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
                    autoComplete={copy.autoComplete}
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
                {onForgotPassword && (
                  <button
                    type="button"
                    className={`absolute top-0 right-0 inline-flex h-5 items-center text-[13px] ${quietLinkClassName}`}
                    onClick={() => onForgotPassword(form.getValues('email'))}
                  >
                    Forgot password?
                  </button>
                )}
                {/* Also carries the server's answer (wrong password, address taken, captcha), so
                    every error on the page appears under a field. */}
                <FieldMessage
                  error={
                    fieldState.error
                      ? field.value
                        ? fieldState.error.message
                        : 'Enter a password'
                      : (errorMessage ?? message)
                  }
                  hint={copy.hint}
                />
              </FormItem>
            )}
          />
        </div>

        {turnstileSiteKey && (
          <div className="mt-3">
            <Turnstile ref={turnstileRef} siteKey={turnstileSiteKey} action={action} onToken={setCaptchaToken} />
          </div>
        )}

        <AuthSubmit busy={form.formState.isSubmitting} busyText={copy.busy}>
          {copy.submit}
        </AuthSubmit>
      </form>
    </Form>
  );
}
