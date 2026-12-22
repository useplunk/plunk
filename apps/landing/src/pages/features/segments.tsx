import {
  FAQSection,
  FeatureCTA,
  FeatureHero,
  FeatureProof,
  FeatureTiles,
  Footer,
  MoreFeatures,
  Navbar,
  SegmentAudiencePicture,
  SegmentEntryPicture,
  SegmentFiltersPicture,
  SegmentGroupsPicture,
  SegmentHeroPicture,
  SegmentStaticPicture,
} from '../../components';
import type {FAQ, FeatureTile} from '../../components';
import {WIKI_URI} from '../../lib/constants';
import React from 'react';
import {NextSeo} from 'next-seo';

/*
 * Follows segments.mdx and segment-filters.mdx. Workflow conditions cannot
 * read segment membership, so the page never says a segment splits a
 * workflow; joining or leaving a tracked segment starts one. Membership is
 * recomputed in the background, so counts can trail by a few minutes.
 */

const tiles: FeatureTile[] = [
  {
    title: 'Filter on what they did.',
    copy: 'Contact fields, events from your app and email activity, with windows like “in the last 14 days”.',
    picture: <SegmentFiltersPicture />,
  },
  {
    title: 'Joining starts a workflow.',
    copy: 'Turn on membership tracking, and a contact who joins or leaves can start a workflow for them.',
    picture: <SegmentEntryPicture />,
  },
  {
    title: 'Send a campaign to it.',
    copy: 'Pick the segment as the audience, and the campaign goes to exactly that group.',
    picture: <SegmentAudiencePicture />,
  },
  {
    title: 'And, or, and groups.',
    copy: 'Combine conditions, nest groups, or build on another segment: Pro users who opened or clicked in the last 14 days.',
    picture: <SegmentGroupsPicture />,
    span: 'half',
  },
  {
    title: 'Or keep a list by hand.',
    copy: 'Static segments hold a fixed group, like beta testers or event attendees. Add and remove people in the dashboard or through the API.',
    picture: <SegmentStaticPicture />,
    span: 'half',
  },
];

const faqs: FAQ[] = [
  {
    question: 'How up to date is a segment?',
    answer:
      'Plunk recalculates membership in the background, so the count can trail by a few minutes. Refresh it from the dashboard or the API when you need the exact number.',
  },
  {
    question: 'What can I filter on?',
    answer:
      'The contact’s email, subscription and sign-up date, any field you store on the contact, events your app tracks, email activity such as opens, clicks and bounces, and membership of another segment.',
  },
  {
    question: 'What is the difference between a dynamic and a static segment?',
    answer:
      'A dynamic segment follows its filters, so people join and leave as their data changes. A static segment only changes when you add or remove someone, in the dashboard or through the API.',
  },
  {
    question: 'What does it cost?',
    answer:
      'Segments are included for everyone, with unlimited contacts. You pay €0.001 per email you send, and nothing for the contacts you keep.',
  },
];

const description =
  'Group contacts by plan, events and email activity. Send campaigns to a segment, or start a workflow when someone joins it. Unlimited contacts, always free.';

export default function SegmentsFeature() {
  return (
    <>
      <NextSeo
        title="Audience Segmentation - Target the Right Contacts | Plunk"
        description={description}
        canonical="https://www.useplunk.com/features/segments"
        openGraph={{
          title: 'Audience Segmentation - Target the Right Contacts | Plunk',
          description,
          url: 'https://www.useplunk.com/features/segments',
          images: [
            {
              url: 'https://www.useplunk.com/api/og?title=Audience+Segmentation&tag=Feature',
              alt: 'Plunk Audience Segmentation',
              width: 1200,
              height: 630,
            },
          ],
        }}
      />

      <Navbar />

      <main className={'text-neutral-800'}>
        <FeatureHero
          title={'Group contacts by what they do.'}
          subtitle={
            'Filter on plan, events and email activity, like Pro users who haven’t opened an email in 30 days. Use the group as a campaign audience, or let joining it start a workflow.'
          }
          docsHref={`${WIKI_URI}/segments`}
          docsLabel={'Segment docs'}
          artifact={<SegmentHeroPicture />}
        />

        <FeatureTiles label={'What a segment does'} tiles={tiles} />

        <FeatureProof
          title={'Built on the contacts you already send to.'}
          body={
            'Every email and event in Plunk is already on the contact, so segments need no import and no sync. Plunk is open source, and 2,500+ products send with it.'
          }
        />

        <FAQSection faqs={faqs} schemaId={'faq-segments'} />

        <FeatureCTA
          title={'Build your first segment.'}
          body={'Create a free account, add your contacts and filter them by what they do.'}
        />

        <MoreFeatures current={'/features/segments'} />
      </main>

      <Footer />
    </>
  );
}
