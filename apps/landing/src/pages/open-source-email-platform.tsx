import Link from 'next/link';
import {NextSeo} from 'next-seo';
import React from 'react';

import {
  FAQSection,
  FeatureCTA,
  FeatureHero,
  FeatureSection,
  FeatureTiles,
  Footer,
  Navbar,
  OpenSourceSnippet,
  OsCloudPicture,
  OsParityPicture,
  OsPlatformPicture,
  OsSesPicture,
  RepositoryFragment,
} from '../components';
import type {FAQ, FeatureTile} from '../components';
import {GuideTable} from '../components/guides';
import {WIKI_URI} from '../lib/constants';

/**
 * For "open source email marketing" and "self-hosted transactional email"
 * searches. The reader is comparing open-source projects, so the page says
 * plainly how Plunk differs from the others, then offers the managed cloud as
 * the easier way to run the same code.
 *
 * Facts about the other projects are kept to language, license, focus and
 * whether an official hosted service exists, checked on each project's own
 * site and GitHub repo on 2026-12-21.
 */
const tiles: FeatureTile[] = [
  {
    title: 'One platform.',
    copy: 'Transactional, campaigns and workflows on one contact list.',
    picture: <OsPlatformPicture />,
  },
  {title: 'One public repo.', copy: 'AGPL-3.0, no license fee.', picture: <RepositoryFragment />},
  {title: 'Your own SES.', copy: 'Self-hosted Plunk sends through your AWS account.', picture: <OsSesPicture />},
  {title: 'Nothing held back.', copy: 'Self-hosted has everything Cloud has.', picture: <OsParityPicture />, span: 'half'},
  {title: 'Or let us run it.', copy: 'Hosted in Germany, €0.001 per email.', picture: <OsCloudPicture />, span: 'half'},
];

const projects: React.ReactNode[][] = [
  ['Plunk', 'Transactional email, campaigns and workflows', 'TypeScript', 'AGPL-3.0', 'Yes, in the EU'],
  ['listmonk', 'Newsletters and mailing lists', 'Go', 'AGPL-3.0', 'No'],
  ['Mautic', 'Marketing automation suite', 'PHP', 'GPL-3.0', 'Through a partner'],
  ['phpList', 'Newsletter management', 'PHP', 'AGPL-3.0', 'Yes'],
  ['useSend', 'Email API on Amazon SES', 'TypeScript', 'AGPL-3.0', 'Yes'],
];

const faqs: FAQ[] = [
  {
    question: 'Is Plunk really open source?',
    answer:
      'Yes. The whole platform is published on GitHub under the GNU AGPL-3.0: the API, the dashboard, the SMTP server, the workers and the documentation. You can read it, run it and change it.',
  },
  {
    question: 'What do I need to self-host Plunk?',
    answer:
      'A server with Docker and Docker Compose, an Amazon SES account for sending, and a domain with subdomains for the API, dashboard and docs. The Compose file starts PostgreSQL, Redis, MinIO and ntfy alongside Plunk.',
  },
  {
    question: 'Is self-hosting free?',
    answer:
      'The software has no license fee. You pay for your server and for Amazon SES, which charges from $0.10 per 1,000 emails. You also take on updates, backups and deliverability monitoring.',
  },
  {
    question: 'Should I self-host or use Plunk Cloud?',
    answer:
      'Self-host if you must keep all data on your own infrastructure. Otherwise Plunk Cloud runs the same platform for you, hosted in Germany, at €0.001 per email with unlimited contacts.',
  },
  {
    question: 'How is Plunk different from listmonk or Mautic?',
    answer:
      'listmonk is a fast, focused newsletter and mailing-list manager. Mautic is a broad PHP marketing automation suite. Plunk is built for product teams: a transactional email API, campaigns and event-triggered workflows on the same contacts.',
  },
];

export default function OpenSourceEmailPlatform() {
  return (
    <>
      <NextSeo
        title="Open-Source Email Marketing & Transactional Platform | Plunk"
        description="Open-source email software for transactional email, campaigns and workflows. Self-host it with Docker, or use the managed EU cloud at €0.001 per email."
        canonical="https://www.useplunk.com/open-source-email-platform"
        openGraph={{
          title: 'Open-Source Email Marketing & Transactional Platform | Plunk',
          description:
            'Open-source email software for transactional email, campaigns and workflows. Self-host it with Docker, or use the managed EU cloud at €0.001 per email.',
          url: 'https://www.useplunk.com/open-source-email-platform',
          images: [
            {
              url: 'https://www.useplunk.com/api/og?title=Open-Source+Email+Platform&tag=Open+source',
              alt: 'Plunk, the open-source email platform',
              width: 1200,
              height: 630,
            },
          ],
        }}
      />

      <Navbar />

      <main className={'text-neutral-800'}>
        <FeatureHero
          title={
            <>
              The open{'\u2011'}source
              <br />
              email platform.
            </>
          }
          subtitle={
            'Transactional email, marketing campaigns and workflows in one AGPL-3.0 codebase. Run it on your own servers, or let us run it for you in the EU.'
          }
          docsHref={`${WIKI_URI}/self-hosting/introduction`}
          docsLabel={'Self-hosting guide'}
          artifact={<OpenSourceSnippet />}
        />

        <FeatureTiles label={'What is in the repository'} tiles={tiles} />

        <FeatureSection
          title={'Open-source email tools, compared'}
          intro={'Each project is good at something different. This is what each one is built for.'}
        >
          <GuideTable head={['Project', 'Built for', 'Language', 'License', 'Official hosting']} rows={projects} />
          <p className={'max-w-[65ch] text-ui text-neutral-600'}>
            Looking at a hosted tool instead? See how Plunk compares to{' '}
            <Link href={'/vs/usesend'} className={'text-neutral-900 underline underline-offset-4'}>
              useSend
            </Link>
            ,{' '}
            <Link href={'/alternatives/resend'} className={'text-neutral-900 underline underline-offset-4'}>
              Resend alternatives
            </Link>{' '}
            and{' '}
            <Link href={'/alternatives/mailchimp'} className={'text-neutral-900 underline underline-offset-4'}>
              Mailchimp alternatives
            </Link>
            .
          </p>
        </FeatureSection>

        <FAQSection faqs={faqs} schemaId={'faq-open-source'} />

        <FeatureCTA title={'Run the same code, without running servers.'} />
      </main>

      <Footer />
    </>
  );
}
