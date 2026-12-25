import {Heading, Link, Section, Text} from '@react-email/components';
import * as React from 'react';
import {EmailLayout} from '../common/EmailLayout';
import {Footer} from '../common/Footer';
import {Header} from '../common/Header';
import {Note} from '../common/Note';

type TwoFactorEvent =
  | 'enabled'
  | 'disabled'
  | 'totp-added'
  | 'totp-removed'
  | 'passkey-added'
  | 'passkey-removed'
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
    body: 'From now on, signing in to Plunk with your password also asks for a second step: a passkey, or a code from your authenticator app.',
  },
  'disabled': {
    heading: 'Two-factor authentication is off',
    body: 'Signing in to Plunk now only needs your password. Your passkeys, authenticator app and recovery codes no longer work.',
  },
  'totp-added': {
    heading: 'An authenticator app was added',
    body: 'You can now also use a code from your authenticator app when you sign in to Plunk. Your recovery codes stay the same.',
  },
  'totp-removed': {
    heading: 'Your authenticator app was removed',
    body: 'Codes from your authenticator app no longer work in Plunk. Two-factor authentication stays on with your other methods.',
  },
  'passkey-added': {
    heading: 'A passkey was added',
    body: 'You can now also use this passkey when you sign in to Plunk with your password. Your recovery codes stay the same.',
  },
  'passkey-removed': {
    heading: 'A passkey was removed',
    body: 'It no longer works in Plunk. Two-factor authentication stays on with your other methods.',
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
  const showCodes = event === 'recovery-code-used' || event === 'recovery-code-used-to-confirm';

  return (
    <EmailLayout>
      <Header />

      <Section className="px-8 pb-10 pt-10">
        <Heading className="mb-2 mt-0 text-2xl font-semibold tracking-tight text-gray-900">{heading}</Heading>

        <Text className={`${showCodes ? 'mb-4' : 'mb-8'} mt-0 text-base leading-relaxed text-gray-600`}>{body}</Text>

        {showCodes && (
          <Text className="mb-8 mt-0 text-base leading-relaxed text-gray-600">
            {recoveryCodesRemaining === 0
              ? 'You have no recovery codes left. Create new ones from your account page.'
              : `You have ${recoveryCodesRemaining} recovery ${recoveryCodesRemaining === 1 ? 'code' : 'codes'} left. If you lost a device, remove it from your account page and add a new one.`}
          </Text>
        )}

        <Section className="mb-8">
          <Link
            href={accountUrl}
            className="inline-block rounded-md bg-gray-900 px-6 py-3 text-sm font-medium text-white no-underline"
          >
            Review your account
          </Link>
        </Section>

        <Note>
          If this wasn&apos;t you, someone else may know your password. Reset it right away from the Plunk login page.
        </Note>
      </Section>

      <Footer landingUrl={landingUrl} />
    </EmailLayout>
  );
}

export default TwoFactorChangedEmail;
