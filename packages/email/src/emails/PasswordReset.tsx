import {Heading, Link, Section, Text} from '@react-email/components';
import * as React from 'react';
import {EmailLayout} from '../common/EmailLayout';
import {Footer} from '../common/Footer';
import {Header} from '../common/Header';
import {Note} from '../common/Note';

interface PasswordResetEmailProps {
  email: string;
  resetUrl: string;
  landingUrl?: string;
}

export function PasswordResetEmail({
  email = 'user@example.com',
  resetUrl = 'https://next-app.useplunk.com/auth/reset-password?token=abc123',
  landingUrl = 'https://www.useplunk.com',
}: PasswordResetEmailProps) {
  return (
    <EmailLayout>
      <Header />

      <Section className="px-8 pb-10 pt-10">
        <Heading className="mb-2 mt-0 text-2xl font-semibold tracking-tight text-gray-900">Reset your password</Heading>

        <Text className="mb-8 mt-0 text-base leading-relaxed text-gray-600">
          We received a request to reset your password. Click the button below to create a new password.
        </Text>

        <Section className="mb-8">
          <Link
            href={resetUrl}
            className="inline-block rounded-md bg-gray-900 px-6 py-3 text-sm font-medium text-white no-underline"
          >
            Reset password
          </Link>
        </Section>

        <Note>
          <>
            This link will expire in 1 hour. If you didn&apos;t request a password reset, you can safely ignore this
            email.
          </>
          <>
            Or copy this link into your browser:
            <br />
            <span className="break-all text-gray-700">{resetUrl}</span>
          </>
        </Note>
      </Section>

      <Footer landingUrl={landingUrl} />
    </EmailLayout>
  );
}

export default PasswordResetEmail;
