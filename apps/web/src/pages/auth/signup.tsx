import type {AuthenticationSchemas} from '@plunk/shared';
import {NextSeo} from '../../components/NextSeo';
import Link from 'next/link';
import {useRouter} from 'next/router';
import React from 'react';

import {AuthLayout, switchLinkClassName} from '../../components/auth/AuthLayout';
import {CredentialsForm} from '../../components/auth/CredentialsForm';
import {LegalConsent} from '../../components/auth/LegalConsent';
import {OAuthButtons, rememberAuthMethod} from '../../components/auth/OAuthButtons';
import {useConfig} from '../../lib/hooks/useConfig';
import {useProjects} from '../../lib/hooks/useProject';
import {useUser} from '../../lib/hooks/useUser';
import {network} from '../../lib/network';

export default function Signup() {
  const {mutate: userMutate} = useUser();
  const {mutate: projectsMutate} = useProjects();
  const {data: config} = useConfig();
  const router = useRouter();

  if (config?.features.signup.signupsDisabled) {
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
        <OAuthButtons />
        <CredentialsForm
          action="signup"
          onSubmit={async values => {
            await network.fetch<{success: true}, typeof AuthenticationSchemas.signup>('POST', '/auth/signup', values);
            rememberAuthMethod('email');
            await userMutate();
            await projectsMutate();
            await router.push('/projects/create');
          }}
        />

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
