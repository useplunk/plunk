import {Heading, Link, Section, Text} from '@react-email/components';
import * as React from 'react';
import {EmailLayout} from '../common/EmailLayout';
import {Footer} from '../common/Footer';
import {Header} from '../common/Header';

export type ProjectSecurityEvent =
  | 'api-key-created'
  | 'api-key-rolled'
  | 'api-key-revoked'
  | 'api-keys-expiring'
  | 'member-added';

interface ProjectSecurityNoticeEmailProps {
  event: ProjectSecurityEvent;
  projectName?: string;
  /** Who did it. Absent for the expiry reminder. */
  actorEmail?: string;
  /** The key, or for `member-added` the person added. */
  subject?: string;
  /** `api-keys-expiring` only: each key and its expiry date, already formatted. */
  expiring?: {name: string; expiresOn: string}[];
  settingsUrl?: string;
  landingUrl?: string;
}

function copy({event, projectName, actorEmail, subject, expiring}: ProjectSecurityNoticeEmailProps) {
  const project = `"${projectName}"`;
  switch (event) {
    case 'api-key-created':
      return {heading: 'A new API key was created', body: `${actorEmail} created the secret key "${subject}" in ${project}.`};
    case 'api-key-rolled':
      return {
        heading: 'An API key was rolled',
        body: `${actorEmail} rolled the secret key "${subject}" in ${project}. Anything using the old key has to switch to the new one before it stops working.`,
      };
    case 'api-key-revoked':
      return {
        heading: 'An API key was revoked',
        body: `${actorEmail} revoked the secret key "${subject}" in ${project}. Anything using it stopped working immediately.`,
      };
    case 'api-keys-expiring':
      return {
        heading: expiring && expiring.length > 1 ? 'API keys expire soon' : 'An API key expires soon',
        body: `These secret keys in ${project} stop working within 7 days. Roll them to get a replacement with the same access.`,
      };
    case 'member-added':
      return {heading: 'A member was added to your project', body: `${actorEmail} added ${subject} to ${project}.`};
  }
}

/**
 * Sent to a project's owners and admins when something that grants access changes: API keys and
 * team members. A takeover that mints a key or adds an account should not go unnoticed.
 */
export function ProjectSecurityNoticeEmail(props: ProjectSecurityNoticeEmailProps) {
  const {
    event = 'api-key-created',
    expiring = [],
    settingsUrl = 'https://next-app.useplunk.com/settings',
    landingUrl = 'https://www.useplunk.com',
  } = props;
  const {heading, body} = copy({
    projectName: 'My project',
    actorEmail: 'someone@example.com',
    subject: 'Production',
    ...props,
    event,
  });

  return (
    <EmailLayout>
      <Header />

      <Section className="px-8 pb-10 pt-10">
        <Heading className="mb-2 mt-0 text-2xl font-semibold tracking-tight text-gray-900">{heading}</Heading>

        <Text className="mb-8 mt-0 text-base leading-relaxed text-gray-600">{body}</Text>

        {event === 'api-keys-expiring' && expiring.length > 0 && (
          <Section className="mb-8 rounded-lg bg-gray-50 px-6 py-4" style={{border: '1px solid #e5e7eb'}}>
            {expiring.map(key => (
              <Text key={key.name + key.expiresOn} className="mb-1 mt-0 text-sm leading-relaxed text-gray-700">
                {key.name}: expires {key.expiresOn}
              </Text>
            ))}
          </Section>
        )}

        <Section className="mb-8">
          <Link
            href={settingsUrl}
            className="inline-block rounded-md bg-gray-900 px-6 py-3 text-sm font-medium text-white no-underline"
          >
            {event === 'member-added' ? 'Review team members' : 'Review API keys'}
          </Link>
        </Section>

        {event !== 'api-keys-expiring' && (
          <Section className="mb-8 rounded-lg bg-amber-50 px-6 py-4" style={{border: '1px solid #fbbf24'}}>
            <Text className="mb-0 mt-0 text-sm leading-relaxed text-amber-900">
              If you don't recognise this change, revoke the key or remove the member, and ask everyone with access to
              reset their password.
            </Text>
          </Section>
        )}
      </Section>

      <Footer landingUrl={landingUrl} />
    </EmailLayout>
  );
}

export default ProjectSecurityNoticeEmail;
