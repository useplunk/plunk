import {
  FAQSection,
  FeatureCTA,
  FeatureHero,
  FeatureProof,
  FeatureTiles,
  Footer,
  MoreFeatures,
  Navbar,
  ScheduleHoldPicture,
  ScheduleMovePicture,
  ScheduleScopePicture,
  ScheduleSkippedPicture,
  ScheduleWorkflowPicture,
  SchedulingHeroPicture,
} from '../../components';
import type {FAQ, FeatureTile} from '../../components';
import {WIKI_URI} from '../../lib/constants';
import React from 'react';
import {NextSeo} from 'next-seo';

/*
 * Follows scheduling.mdx and throttling.mdx. A throttled send stores nothing
 * and is never billed; the window runs from when the email went out; two
 * calls at once can't both send. In the dashboard a scheduled email can be
 * cancelled (Activity → Scheduled); moving it is an API call. Example dates
 * are in early 2027 so a pasted example is still in the future.
 */

const tiles: FeatureTile[] = [
  {
    title: 'Hold it for later.',
    copy: 'Add a time up to 30 days ahead, and what you scheduled is what goes out.',
    picture: <ScheduleHoldPicture />,
  },
  {
    title: 'Move it or cancel it.',
    copy: 'Until it goes out, move it with the API or cancel it from the dashboard.',
    picture: <ScheduleMovePicture />,
  },
  {
    title: 'Skipped sends cost nothing.',
    copy: 'Call it on every request. A recipient gets one email per window, and the skipped calls aren’t billed or stored.',
    picture: <ScheduleSkippedPicture />,
  },
  {
    title: 'Per organisation, or for the whole team.',
    copy: 'Hold a usage warning per organisation, or send an outage alert to the on-call team once an hour.',
    picture: <ScheduleScopePicture />,
    span: 'half',
  },
  {
    title: 'Workflows too.',
    copy: 'Set “At most once per period” on who can enter a workflow, and repeated events start nothing.',
    picture: <ScheduleWorkflowPicture />,
    span: 'half',
  },
];

const faqs: FAQ[] = [
  {
    question: 'What if two requests arrive at the same moment?',
    answer: 'Only one of them sends. The other is answered as throttled, so a burst of calls still means one email.',
  },
  {
    question: 'What if someone unsubscribes while a marketing email waits?',
    answer:
      'Plunk checks again when the time comes. A marketing email to someone who unsubscribed in the meantime is cancelled instead of sent.',
  },
  {
    question: 'Can I schedule further than 30 days ahead?',
    answer: 'Not on a single send. For anything further out, or anything with conditions, use a workflow with a wait step.',
  },
  {
    question: 'How is this different from retrying with the same key?',
    answer:
      'A retry key makes one request safe to repeat. A throttle spaces out many different requests for the same notification. You can use both on the same call.',
  },
  {
    question: 'What does it cost?',
    answer:
      'Scheduling and throttling are included for everyone. A scheduled email costs €0.001 when it goes out, and a throttled send costs nothing.',
  },
];

const TITLE = 'Schedule and Throttle Transactional Email | Plunk';
const DESCRIPTION =
  'Schedule a transactional email up to 30 days ahead, or send a notification at most once per period, with one field on the send call. Throttled sends are never billed.';

export default function SchedulingAndThrottlingFeature() {
  return (
    <>
      <NextSeo
        title={TITLE}
        description={DESCRIPTION}
        canonical="https://www.useplunk.com/features/scheduling-and-throttling"
        openGraph={{
          title: TITLE,
          description: DESCRIPTION,
          url: 'https://www.useplunk.com/features/scheduling-and-throttling',
          images: [
            {
              url: 'https://www.useplunk.com/api/og?title=Scheduling+and+Throttling&tag=Feature',
              alt: 'Plunk scheduling and throttling',
              width: 1200,
              height: 630,
            },
          ],
        }}
      />

      <Navbar />

      <main className={'text-neutral-800'}>
        <FeatureHero
          title={'Send it later, or once a day at most.'}
          subtitle={
            'Add a time to hold an email for up to 30 days, or a window to send it once per period and skip the repeats. Both are fields on the send call you already make.'
          }
          docsHref={`${WIKI_URI}/throttling`}
          docsLabel={'Read the guide'}
          artifact={<SchedulingHeroPicture />}
        />

        <FeatureTiles label={'What you can do'} tiles={tiles} />

        <FeatureProof
          title={'Same send call, same price.'}
          body={
            'Scheduling and throttling are included for everyone, and a skipped send is never billed. Plunk is open source, and 2,500+ products send with it.'
          }
        />

        <FAQSection faqs={faqs} schemaId={'faq-scheduling-throttling'} />

        <FeatureCTA
          title={'Send your first scheduled email.'}
          body={'Create a free account and add a time or a window to the send call you already make.'}
        />

        <MoreFeatures current={'/features/scheduling-and-throttling'} />
      </main>

      <Footer />
    </>
  );
}
