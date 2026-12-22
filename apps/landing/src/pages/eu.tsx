import {NextSeo} from 'next-seo';
import React from 'react';

import {
  ComposeUpPicture,
  EuDataSnippet,
  EuDpaPicture,
  EuRetentionPicture,
  EuTrackingPicture,
  FAQSection,
  FeatureCTA,
  FeatureHero,
  FeatureProof,
  FeatureTiles,
  Footer,
  Navbar,
} from '../components';
import type {FAQ, FeatureTile} from '../components';

/**
 * The EU page answers one search: an email platform a European team can use
 * without a data-transfer argument. Every claim is taken from the DPA and the
 * privacy policy, which is also where the page sends anyone who needs more.
 */
const tiles: FeatureTile[] = [
  {title: 'Tracking is up to you.', copy: 'Track everything, marketing only, or nothing.', picture: <EuTrackingPicture />, span: 'half'},
  {
    title: 'Email bodies deleted after 90 days.',
    copy: 'So personal data doesn’t pile up.',
    picture: <EuRetentionPicture />,
    span: 'half',
  },
  {title: 'DPA included.', copy: 'Part of the terms, nothing to sign.', picture: <EuDpaPicture />, span: 'half'},
  {title: 'Or run it yourself.', copy: 'Open source, on your own servers.', picture: <ComposeUpPicture />, span: 'half'},
];

const faqs: FAQ[] = [
  {
    question: 'Is Plunk GDPR compliant?',
    answer:
      'Plunk acts as a processor for the contacts you send to, with a Data Processing Agreement covering processing, security, sub-processors, data subject requests and breach notification within 48 hours. You remain the controller, so you still need a lawful basis, such as consent, for the email you send.',
  },
  {
    question: 'Where is my data stored?',
    answer:
      'Contacts, templates, campaigns, workflows, email history and account data are stored in Germany. Stored personal data is not routinely transferred outside the EU.',
  },
  {
    question: 'Does email leave the EU when it is sent?',
    answer:
      'Plunk sends through Amazon SES in Sweden. On its way to a recipient’s mail server a message can pass outside the EU, but it is not stored there.',
  },
  {
    question: 'Can I keep everything on my own infrastructure?',
    answer:
      'Yes. Plunk is open source under AGPL-3.0 and runs with Docker, so you can host it yourself, in any region you choose.',
  },
  {
    question: 'Where can I find the DPA and the sub-processor list?',
    answer: 'Both are on the Data Processing Agreement page, which also lists exactly what each sub-processor does.',
  },
];

export default function EuHosting() {
  return (
    <>
      <NextSeo
        title="GDPR-Compliant Email Platform, Hosted in the EU | Plunk"
        description="An email platform with your contacts and email data stored in Germany. Transactional email, campaigns and workflows with a DPA and three sub-processors."
        canonical="https://www.useplunk.com/eu"
        openGraph={{
          title: 'GDPR-Compliant Email Platform, Hosted in the EU | Plunk',
          description:
            'An email platform with your contacts and email data stored in Germany. Transactional email, campaigns and workflows with a DPA and three sub-processors.',
          url: 'https://www.useplunk.com/eu',
          images: [
            {
              url: 'https://www.useplunk.com/api/og?title=Hosted+in+the+EU&tag=Privacy',
              alt: 'Plunk, hosted in the EU',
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
              Email infrastructure
              <br />
              that stays in Europe.
            </>
          }
          subtitle={
            'Transactional email, campaigns and workflows, with your contacts and email history stored in Germany. A DPA is included, and the sub-processor list fits on one line.'
          }
          docsHref={'/dpa'}
          docsLabel={'Read the DPA'}
          artifact={<EuDataSnippet />}
        />

        <FeatureTiles label={'What the EU setup includes'} tiles={tiles} />

        <FeatureProof
          title={'Your data stays in Germany.'}
          body={'Contacts, templates and email history are stored in the EU. Plunk is open source, and 2,500+ products send with it.'}
        />


        <FAQSection faqs={faqs} schemaId={'faq-eu'} />

        <FeatureCTA title={'Keep your email data in the EU.'} />
      </main>

      <Footer />
    </>
  );
}
