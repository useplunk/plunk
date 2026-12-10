import {Heading, Link, Section, Text} from '@react-email/components';
import * as React from 'react';
import {EmailLayout} from '../common/EmailLayout';
import {Footer} from '../common/Footer';
import {Header} from '../common/Header';

type TwoFactorEvent =
  | 'enabled'
  | 'disabled'
  | 'recovery-codes-regenerated'
  | 'recovery-code-used'
  | 'recovery-code-used-to-confirm';

interface TwoFactorChangedEmailProps {
  event: TwoFactorEvent;
  /** Only shown when a recovery code was used. */
  recoveryCodesRemaining?: number;
  accountUrl?: string;
  landingUrl?: string;
}

const COPY: Record<TwoFactorEvent, {heading: string; body: string}> = {
  'enabled': {
    heading: 'Two-factor authentication is on',
    body: 'From now on, signing in to Plunk with your password also asks for a code from your authenticator app.',
  },
  'disabled': {
    heading: 'Two-factor authentication is off',
    body: 'Signing in to Plunk now only needs your password. Your authenticator app and recovery codes no longer work.',
  },
  'recovery-codes-regenerated': {
    heading: 'New recovery codes were created',
    body: 'Your previous recovery codes no longer work. Keep the new ones somewhere safe, away from your phone.',
  },
  'recovery-code-used': {
    heading: 'A recovery code was used to sign in',
    body: 'Someone signed in to your Plunk account with your password and one of your recovery codes.',
  },
  'recovery-code-used-to-confirm': {
    heading: 'A recovery code was used to confirm a change',
    body: 'One of your recovery codes was used to confirm a sensitive change in Plunk, such as creating an API key or adding a team member.',
  },
};

/**
 * Security notice sent whenever two-factor authentication changes on an account, so a takeover
 * that switches it off or burns a recovery code does not go unnoticed.
 */
export function TwoFactorChangedEmail({
  event = 'enabled',
  recoveryCodesRemaining = 9,
  accountUrl = 'https://next-app.useplunk.com/account',
  landingUrl = 'https://www.useplunk.com',
}: TwoFactorChangedEmailProps) {
  const {heading, body} = COPY[event];

  return (
    <EmailLayout>
      <Header />

      <Section className="px-8 pb-10 pt-10">
        <Heading className="mb-2 mt-0 text-2xl font-semibold tracking-tight text-gray-900">{heading}</Heading>

        <Text className="mb-8 mt-0 text-base leading-relaxed text-gray-600">{body}</Text>

        {(event === 'recovery-code-used' || event === 'recovery-code-used-to-confirm') && (
          <Section className="mb-8 rounded-lg bg-gray-50 px-6 py-4" style={{border: '1px solid #e5e7eb'}}>
            <Text className="mb-0 mt-0 text-sm leading-relaxed text-gray-700">
              {recoveryCodesRemaining === 0
                ? 'You have no recovery codes left. Create new ones from your account page.'
                : `You have ${recoveryCodesRemaining} recovery ${recoveryCodesRemaining === 1 ? 'code' : 'codes'} left. If you lost your phone, set up your authenticator app again from your account page.`}
            </Text>
          </Section>
        )}

        <Section className="mb-8">
          <Link
            href={accountUrl}
            className="inline-block rounded-md bg-gray-900 px-6 py-3 text-sm font-medium text-white no-underline"
          >
            Review your account
          </Link>
        </Section>

        <Section className="mb-8 rounded-lg bg-amber-50 px-6 py-4" style={{border: '1px solid #fbbf24'}}>
          <Text className="mb-0 mt-0 text-sm leading-relaxed text-amber-900">
            If this wasn't you, someone else may know your password. Reset it right away from the Plunk login page.
          </Text>
        </Section>
      </Section>

      <Footer landingUrl={landingUrl} />
    </EmailLayout>
  );
}

export default TwoFactorChangedEmail;
