import {
  FAQSection,
  FeatureCTA,
  FeatureHero,
  FeatureProof,
  FeatureTiles,
  Footer,
  MoreFeatures,
  Navbar,
  SmtpAttachmentPicture,
  SmtpClientsPicture,
  SmtpHeroPicture,
  SmtpKeyPicture,
  SmtpTrackingPicture,
} from '../../components';
import type {FAQ, FeatureTile} from '../../components';
import {WIKI_URI} from '../../lib/constants';
import React from 'react';
import {NextSeo} from 'next-seo';

/*
 * Most visitors come from search looking for the settings, so the hero shows
 * them. Limits are apps/smtp's defaults: 5 recipients per message
 * (MAX_RECIPIENTS) and 10 MB of attachments (MAX_ATTACHMENT_SIZE_MB).
 */

const tiles: FeatureTile[] = [
  {
    title: 'Tracked like the API.',
    copy: 'SMTP mail goes out the same way as API mail, so opens, clicks and bounces show up on the contact.',
    picture: <SmtpTrackingPicture />,
  },
  {
    title: 'A key that can only send.',
    copy: 'Give WordPress a key that can send email and nothing else, from the domains you pick.',
    picture: <SmtpKeyPicture />,
  },
  {
    title: 'Attachments included.',
    copy: 'Invoices and other files go through as they are, up to 10 MB per email.',
    picture: <SmtpAttachmentPicture />,
  },
  {
    title: 'Works with what you already run.',
    copy: 'Anything that can send through a mail server can send through Plunk.',
    picture: <SmtpClientsPicture />,
    span: 'full',
  },
];

const faqs: FAQ[] = [
  {
    question: 'Should I use SMTP or the API?',
    answer:
      'Use SMTP when something already sends mail and you do not want to change it. Use the API when you want Plunk templates or want the send to start a workflow.',
  },
  {
    question: 'Which ports and encryption are supported?',
    answer: 'Port 465 with TLS from the start, and port 587 with STARTTLS. Both are encrypted in transit.',
  },
  {
    question: 'Can one message go to several people?',
    answer: 'Yes, up to 5 recipients per message, counting To, CC and BCC together.',
  },
  {
    question: 'What does it cost?',
    answer: 'SMTP is included for everyone. You pay €0.001 per email you send, the same as the API, with unlimited contacts.',
  },
];

const description =
  'Send email through Plunk from WordPress, Supabase Auth, Nodemailer or any SMTP client. Four settings, the same tracking as the API and €0.001 per email.';

export default function SmtpFeature() {
  return (
    <>
      <NextSeo
        title="SMTP Server for Transactional Email | Plunk"
        description={description}
        canonical="https://www.useplunk.com/features/smtp"
        openGraph={{
          title: 'SMTP Server for Transactional Email | Plunk',
          description,
          url: 'https://www.useplunk.com/features/smtp',
          images: [
            {
              url: 'https://www.useplunk.com/api/og?title=SMTP+Server&tag=Feature',
              alt: 'Plunk SMTP Server',
              width: 1200,
              height: 630,
            },
          ],
        }}
      />

      <Navbar />

      <main className={'text-neutral-800'}>
        <FeatureHero
          title={'Send from any SMTP client.'}
          subtitle={
            'WordPress, Supabase Auth, Nodemailer or an app you can’t change: enter four settings and its email goes out through Plunk.'
          }
          docsHref={`${WIKI_URI}/verifying-domains`}
          docsLabel={'Set up your domain'}
          artifact={<SmtpHeroPicture />}
        />

        <FeatureTiles label={'What you get over SMTP'} tiles={tiles} />

        <FeatureProof
          title={'One bill for every route.'}
          body={
            'SMTP, the API and campaigns use the same domains and contacts, at the same price. Plunk is open source, and 2,500+ products send with it.'
          }
        />

        <FAQSection faqs={faqs} schemaId={'faq-smtp'} />

        <FeatureCTA
          title={'Point your app at Plunk.'}
          body={'Create a free account, verify your domain and paste the settings.'}
        />

        <MoreFeatures current={'/features/smtp'} />
      </main>

      <Footer />
    </>
  );
}
