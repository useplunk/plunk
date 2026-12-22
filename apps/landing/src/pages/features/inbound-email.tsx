import {
  FAQSection,
  FeatureCTA,
  FeatureHero,
  FeatureProof,
  FeatureTiles,
  Footer,
  InboundAddressesPicture,
  InboundContactPicture,
  InboundForwardPicture,
  InboundHeroPicture,
  InboundReplyPicture,
  InboundRoutePicture,
  MoreFeatures,
  Navbar,
} from '../../components';
import type {FAQ, FeatureTile} from '../../components';
import {WIKI_URI} from '../../lib/constants';
import React from 'react';
import {NextSeo} from 'next-seo';

/*
 * Follows receiving-emails.mdx. Plunk records spam, virus, SPF, DKIM and DMARC
 * verdicts but delivers every message, so nothing here says mail is filtered.
 * There is no inbound webhook as such: forwarding is a webhook step in a
 * workflow. Pointing a domain's MX at Plunk replaces any mailbox on it, so the
 * FAQ says to use a subdomain.
 */

const tiles: FeatureTile[] = [
  {
    title: 'Every address at once.',
    copy: 'One MX record, and support@, billing@ and anything else at the domain arrive.',
    picture: <InboundAddressesPicture />,
  },
  {
    title: 'Senders become contacts.',
    copy: 'Whoever writes in is added or updated, ready for workflows and campaigns.',
    picture: <InboundContactPicture />,
  },
  {
    title: 'Reply straight away.',
    copy: 'Each message starts a workflow, which can send an auto-reply.',
    picture: <InboundReplyPicture />,
  },
  {
    title: 'Forward it to your tools.',
    copy: 'A webhook step sends the sender, subject and body to your help desk, CRM or API.',
    picture: <InboundForwardPicture />,
    span: 'half',
  },
  {
    title: 'Route by address and by checks.',
    copy: 'Branch on who it was sent to, and on the spam, virus, SPF, DKIM and DMARC results Plunk records for every message.',
    picture: <InboundRoutePicture />,
    span: 'half',
  },
];

const faqs: FAQ[] = [
  {
    question: 'Will this break my existing mailbox?',
    answer:
      'It would if you point your main domain at Plunk: a domain has one place its mail goes, so Google Workspace or Microsoft 365 would stop receiving. Use a subdomain such as support.acme.com for Plunk and keep your mailbox where it is.',
  },
  {
    question: 'Is spam filtered out?',
    answer:
      'Plunk checks every message for spam and viruses, and records its SPF, DKIM and DMARC results, but delivers everything. Your workflow drops what fails with one condition.',
  },
  {
    question: 'Are attachments kept?',
    answer:
      'No. Plunk keeps the sender, the recipients, the subject and the cleaned-up body. Attachments and the original raw message are not stored.',
  },
  {
    question: 'What does it cost?',
    answer:
      'Each received email counts like a sent one: €0.001. You can cap inbound per project so a flood of mail never runs up a bill.',
  },
];

const description =
  'Receive email at any address on your domain. The sender becomes a contact, and a workflow can reply, forward the message to your tools or route it. €0.001 per email.';

export default function InboundEmailFeature() {
  return (
    <>
      <NextSeo
        title="Inbound Email: Receive Email at Your Domain | Plunk"
        description={description}
        canonical="https://www.useplunk.com/features/inbound-email"
        openGraph={{
          title: 'Inbound Email: Receive Email at Your Domain | Plunk',
          description,
          url: 'https://www.useplunk.com/features/inbound-email',
          images: [
            {
              url: 'https://www.useplunk.com/api/og?title=Inbound+Email&tag=Feature',
              alt: 'Plunk Inbound Email',
              width: 1200,
              height: 630,
            },
          ],
        }}
      />

      <Navbar />

      <main className={'text-neutral-800'}>
        <FeatureHero
          title={'Receive email at your own domain.'}
          subtitle={
            'Mail to any address at your domain lands in Plunk, the sender becomes a contact, and a workflow can reply, forward or file it.'
          }
          docsHref={`${WIKI_URI}/receiving-emails`}
          docsLabel={'Inbound docs'}
          artifact={<InboundHeroPicture />}
        />

        <FeatureTiles label={'What happens to a message'} tiles={tiles} />

        <FeatureProof
          title={'Same contacts, same workflows.'}
          body={
            'Inbound mail lands on the contacts and workflows you already use for sending, next to the emails you sent them. Plunk is open source, and 2,500+ products send with it.'
          }
        />

        <FAQSection faqs={faqs} schemaId={'faq-inbound-email'} />

        <FeatureCTA
          title={'Point a domain at Plunk.'}
          body={'Create a free account, verify a subdomain and add one MX record.'}
        />

        <MoreFeatures current={'/features/inbound-email'} />
      </main>

      <Footer />
    </>
  );
}
