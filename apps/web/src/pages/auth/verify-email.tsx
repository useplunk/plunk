import type {AuthenticationSchemas} from '@plunk/shared';
import {IconSpinner} from '@plunk/ui';
import {NextSeo} from '../../components/NextSeo';
import Link from 'next/link';
import {useRouter} from 'next/router';
import React, {useEffect, useRef, useState} from 'react';

import {AuthLayout, switchLinkClassName} from '../../components/auth/AuthLayout';
import {ResendVerificationButton} from '../../components/auth/ResendVerificationButton';
import {useUser} from '../../lib/hooks/useUser';
import {emailLinkErrorText, network} from '../../lib/network';

/** Waits for the click on the link in the email, or handles that click when the address has its token. */
export default function VerifyEmail() {
  const router = useRouter();
  const token = typeof router.query.token === 'string' ? router.query.token : null;

  return (
    <>
      <NextSeo title="Verify email" />
      {token ? (
        <VerifyToken key={token} token={token} />
      ) : (
        <AuthLayout
          title="Check your email"
          description="We sent a verification link to your inbox. Click it to verify your account."
        >
          <ResendActions />
        </AuthLayout>
      )}
    </>
  );
}

function VerifyToken({token}: {token: string}) {
  const router = useRouter();
  const {mutate: mutateUser} = useUser();
  const [result, setResult] = useState<'verified' | {error: string} | null>(null);
  // A token works once, and effects run twice in development.
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;

    network
      .fetch<{success: boolean}, typeof AuthenticationSchemas.verifyEmail>('POST', '/auth/verify-email', {token})
      .then(
        () => {
          setResult('verified');
          void mutateUser();
          setTimeout(() => void router.push('/'), 2000);
        },
        (error: unknown) =>
          setResult({error: emailLinkErrorText(error, 'This link has expired or was already used. Send a new one.')}),
      );
  }, [token, router, mutateUser]);

  if (result === 'verified') {
    return (
      <AuthLayout title="Email verified" description="Taking you to your dashboard…">
        {null}
      </AuthLayout>
    );
  }

  if (result) {
    return (
      <AuthLayout title="Verification failed" description={result.error}>
        <ResendActions />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Verifying your email">
      <div className="flex justify-center">
        <IconSpinner />
      </div>
    </AuthLayout>
  );
}

function ResendActions() {
  return (
    <>
      <ResendVerificationButton className="h-10 w-full" />
      <p className="mt-6 text-center text-sm">
        <Link href="/auth/login" className={switchLinkClassName}>
          Back to log in
        </Link>
      </p>
    </>
  );
}
