import {Heading, Link, Section, Text} from '@react-email/components';
import * as React from 'react';
import {EmailLayout} from '../common/EmailLayout';
import {Footer} from '../common/Footer';
import {Header} from '../common/Header';
import {Note} from '../common/Note';

interface AppConnectedEmailProps {
  appName?: string;
  accountUrl?: string;
  landingUrl?: string;
}

/** Sent when an AI app is connected to an account, so that one the user didn't connect gets noticed. */
export function AppConnectedEmail({
  appName = 'Claude',
  accountUrl = 'https://next-app.useplunk.com/account',
  landingUrl = 'https://www.useplunk.com',
}: AppConnectedEmailProps) {
  return (
    <EmailLayout>
      <Header />

      <Section className="px-8 pb-10 pt-10">
        <Heading className="mb-2 mt-0 text-2xl font-semibold tracking-tight text-gray-900">
          An app was connected to your account
        </Heading>

        <Text className="mb-8 mt-0 text-base leading-relaxed text-gray-600">
          &quot;{appName}&quot; can now use Plunk on your behalf, with the access you chose. You can see what it can do
          and disconnect it from your account page.
        </Text>

        <Section className="mb-8">
          <Link
            href={accountUrl}
            className="inline-block rounded-md bg-gray-900 px-6 py-3 text-sm font-medium text-white no-underline"
          >
            Review connected apps
          </Link>
        </Section>

        <Note>If this wasn&apos;t you, disconnect the app and reset your password.</Note>
      </Section>

      <Footer landingUrl={landingUrl} />
    </EmailLayout>
  );
}

export default AppConnectedEmail;
