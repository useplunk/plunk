import {
  CampaignApiPicture,
  CampaignAudiencePicture,
  CampaignFooterPicture,
  CampaignHeroPicture,
  CampaignLossPicture,
  CampaignSchedulePicture,
  FAQSection,
  FeatureCTA,
  FeatureHero,
  FeatureProof,
  FeatureTiles,
  Footer,
  MoreFeatures,
  Navbar,
} from '../../components';
import type {FAQ, FeatureTile} from '../../components';
import {WIKI_URI} from '../../lib/constants';
import React from 'react';
import {NextSeo} from 'next-seo';

/*
 * Answers who gets it, when it goes out, what it did, and whether opt-outs
 * are handled. Test sends go to project members with fields left unfilled
 * (CampaignService.sendTest), so nothing here promises a filled-in test.
 */

const tiles: FeatureTile[] = [
  {
    title: 'Everyone, or just a segment.',
    copy: 'Send to your whole list, to a segment that stays up to date, or to a filter for this send only.',
    picture: <CampaignAudiencePicture />,
  },
  {
    title: 'Sends when you say.',
    copy: 'Send now or pick a time, and cancel any time before it goes out.',
    picture: <CampaignSchedulePicture />,
    center: true,
  },
  {
    title: 'Unsubscribes handled.',
    copy: 'Plunk adds a footer to every campaign, and anyone who opts out is skipped from then on.',
    picture: <CampaignFooterPicture />,
    bleed: true,
  },
  {
    title: 'See who you lost.',
    copy: 'Unsubscribes, bounces and spam reports for each campaign, with the people behind every number.',
    picture: <CampaignLossPicture />,
    span: 'half',
  },
  {
    title: 'Or send it from code.',
    copy: 'Create, test, schedule and send campaigns through the API, and read the results back.',
    picture: <CampaignApiPicture />,
    span: 'half',
  },
];

const faqs: FAQ[] = [
  {
    question: 'What is the difference between a campaign and a workflow?',
    answer:
      'A campaign is one email to many people at once, like a product update. A workflow sends to one person at a time, when they do something in your product.',
  },
  {
    question: 'Can I send a test first?',
    answer: 'Yes. Send a test to anyone on your project before the campaign goes out.',
  },
  {
    question: 'Can I send campaigns from code?',
    answer: 'Yes. The API can create a campaign, send a test, schedule or send it, and read its results.',
  },
  {
    question: 'What does it cost?',
    answer:
      'Campaigns are included for everyone. You pay €0.001 per email you send, with unlimited contacts, so a large list you rarely mail costs nothing to keep.',
  },
];

const description =
  'Send product updates and newsletters to everyone or to a segment, schedule them and see who opened. €0.001 per email, with unlimited contacts.';

export default function CampaignsFeature() {
  return (
    <>
      <NextSeo
        title="Email Campaigns & Newsletters for SaaS | Plunk"
        description={description}
        canonical="https://www.useplunk.com/features/campaigns"
        openGraph={{
          title: 'Email Campaigns & Newsletters for SaaS | Plunk',
          description,
          url: 'https://www.useplunk.com/features/campaigns',
          images: [
            {
              url: 'https://www.useplunk.com/api/og?title=Email+Campaigns&tag=Feature',
              alt: 'Plunk Email Campaigns',
              width: 1200,
              height: 630,
            },
          ],
        }}
      />

      <Navbar />

      <main className={'text-neutral-800'}>
        <FeatureHero
          title={'Send updates to the right people.'}
          subtitle={
            'Write it in the same editor as your templates, pick everyone or a segment, and send now or at a set time.'
          }
          docsHref={`${WIKI_URI}/campaigns`}
          docsLabel={'Campaign docs'}
          artifact={<CampaignHeroPicture />}
        />

        <FeatureTiles label={'What a campaign does'} tiles={tiles} />

        <FeatureProof
          title={'One list for product and marketing email.'}
          body={
            'Campaigns go to the contacts your app already creates, so there is no export and no sync. Plunk is open source, and 2,500+ products send with it.'
          }
        />

        <FAQSection faqs={faqs} schemaId={'faq-campaigns'} />

        <FeatureCTA
          title={'Send your first campaign.'}
          body={'Create a free account, import your contacts and send yourself a test.'}
        />

        <MoreFeatures current={'/features/campaigns'} />
      </main>

      <Footer />
    </>
  );
}
