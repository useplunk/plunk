import Link from 'next/link';
import {NextSeo} from 'next-seo';
import React from 'react';

import {
  ComparisonTable,
  FAQSection,
  FeatureCTA,
  FeatureHero,
  FeatureSection,
  FeatureTiles,
  Footer,
  MoreFeatures,
  Navbar,
  SesBounceFragment,
  SesDomainFragment,
  SesHistoryPicture,
  SesProductsPicture,
  SesReputationPicture,
  SesSnippet,
  StepSequence,
} from '../components';
import type {ComparisonRow, FAQ, FeatureTile, Step} from '../components';
import {WIKI_URI} from '../lib/constants';

/**
 * For people searching for a dashboard or UI on top of Amazon SES. The
 * comparison page (/vs/amazon-ses) argues "platform vs raw delivery"; this one
 * answers "what do I put in front of SES", with two answers: Plunk Cloud runs
 * SES for you, or self-hosted Plunk runs on your own SES account.
 */
const tiles: FeatureTile[] = [
  {title: 'Bounces handled.', copy: 'A bounce or complaint unsubscribes the contact.', picture: <SesBounceFragment />},
  {title: 'Domains set up for you.', copy: 'Plunk configures SES and shows the DNS records.', picture: <SesDomainFragment />},
  {
    title: 'Reputation per project.',
    copy: 'Bounce and complaint rates, with a warning when they climb.',
    picture: <SesReputationPicture />,
  },
  {title: 'Every email, kept.', copy: 'Status, opens and clicks for every message.', picture: <SesHistoryPicture />, span: 'half'},
  {title: 'Campaigns and workflows too.', copy: 'On the same SES setup.', picture: <SesProductsPicture />, span: 'half'},
];

/**
 * The SES console against Plunk. SES's side checked on 2026-12-21 against the
 * AWS docs: Virtual Deliverability Manager (vdm-dashboard.html) searches the
 * last 30 days of single emails and is paid (aws.amazon.com/ses/pricing);
 * contact lists per sending-email-list-management.html.
 */
const comparison: ComparisonRow[] = [
  {feature: 'Every email, searchable', plunk: true, competitor: 'Last 30 days, paid add-on'},
  {feature: 'Opens and clicks per email', plunk: true, competitor: 'Paid add-on'},
  {feature: 'Bounces update your contacts', plunk: 'Automatic', competitor: 'Via SNS, you build it'},
  {feature: 'Contacts', plunk: 'Full history', competitor: 'Basic contact lists'},
  {feature: 'Campaigns and workflows', plunk: true, competitor: false},
];

const steps: Step[] = [
  {
    title: 'Create an IAM user',
    body: 'Give Plunk a user with permission to send and verify domains in SES, and nothing else.',
  },
  {
    title: 'Connect SES events',
    body: 'Point SES at Plunk through an SNS topic and two configuration sets, so deliveries, bounces and complaints flow back.',
  },
  {
    title: 'Add your domain',
    body: 'Plunk verifies it in SES and gives you the DNS records. From then on everything happens in the dashboard.',
  },
];

const faqs: FAQ[] = [
  {
    question: 'Does Amazon SES have a dashboard?',
    answer:
      'The SES console shows sending statistics and settings, and its paid Virtual Deliverability Manager lets you search emails from the last 30 days. It has no campaigns, workflows or contact history. Plunk adds those.',
  },
  {
    question: 'Can I use Plunk with my own SES account?',
    answer:
      'Yes, by self-hosting Plunk. You give it IAM credentials and an SNS topic, and it sends through your SES account at your SES rates. Plunk Cloud uses Plunk’s own SES setup, so you do not need an AWS account at all.',
  },
  {
    question: 'Do I need to get out of the SES sandbox?',
    answer:
      'On Plunk Cloud, no: Plunk’s SES account already has production access. When self-hosting on your own AWS account, you request production access from AWS once, the same as for any SES setup.',
  },
  {
    question: 'How much does it cost?',
    answer:
      'Plunk Cloud is €0.001 per email and covers SES itself. Self-hosted Plunk is free software; you pay AWS for SES and your own server.',
  },
  {
    question: 'Is this the same deliverability as SES?',
    answer:
      'Yes. Every email goes out through Amazon SES. Plunk adds the parts that protect deliverability over time: suppressing bounced addresses, unsubscribing complainers and warning you when rates climb.',
  },
];

export default function AwsSes() {
  return (
    <>
      <NextSeo
        title="Amazon SES Dashboard: Contacts, Templates & Tracking | Plunk"
        description="A dashboard and email platform for Amazon SES. Email logs, bounce handling, templates, campaigns and workflows, hosted for you or on your own SES account."
        canonical="https://www.useplunk.com/aws-ses"
        openGraph={{
          title: 'Amazon SES Dashboard: Contacts, Templates & Tracking | Plunk',
          description:
            'A dashboard and email platform for Amazon SES. Email logs, bounce handling, templates, campaigns and workflows, hosted or on your own SES account.',
          url: 'https://www.useplunk.com/aws-ses',
          images: [
            {
              url: 'https://www.useplunk.com/api/og?title=The+Dashboard+for+Amazon+SES&tag=Feature',
              alt: 'Plunk, the dashboard for Amazon SES',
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
              The dashboard
              <br />
              Amazon SES is missing.
            </>
          }
          subtitle={
            'SES delivers email. Plunk adds the rest: a log of every message, bounce handling, contacts, templates, campaigns and workflows. Use it hosted, or on your own SES account.'
          }
          docsHref={`${WIKI_URI}/self-hosting/email-setup`}
          docsLabel={'SES setup guide'}
          artifact={<SesSnippet />}
        />

        <FeatureTiles label={'What Plunk adds to SES'} tiles={tiles} />

        <FeatureSection
          title={'The SES console or Plunk'}
          intro={'The console is built to configure SES, not to run email on it. These are the gaps.'}
        >
          <ComparisonTable competitorName={'SES console'} rows={comparison} />
        </FeatureSection>

        <FeatureSection
          title={'On your own SES account'}
          intro={'Self-hosted Plunk sends through your AWS account. Setup takes three steps.'}
        >
          <StepSequence steps={steps} />
          <p className={'mt-12 max-w-[65ch] text-ui text-neutral-600'}>
            Rather not run it? Plunk Cloud uses Plunk’s own SES account, so there is nothing to set up in AWS. See{' '}
            <Link href={'/pricing'} className={'text-neutral-900 underline underline-offset-4'}>
              pricing
            </Link>{' '}
            or how Plunk compares to{' '}
            <Link href={'/vs/amazon-ses'} className={'text-neutral-900 underline underline-offset-4'}>
              using SES directly
            </Link>
            .
          </p>
        </FeatureSection>

        <FAQSection faqs={faqs} schemaId={'faq-aws-ses'} />

        <FeatureCTA title={'Put a dashboard on SES today.'} />

        <MoreFeatures current={'/aws-ses'} />
      </main>

      <Footer />
    </>
  );
}
