import {
  FAQSection,
  FeatureCTA,
  FeatureHero,
  FeatureProof,
  FeatureTiles,
  Footer,
  MoreFeatures,
  Navbar,
  WorkflowEventPicture,
  WorkflowExitPicture,
  WorkflowHeroPicture,
  WorkflowRunsPicture,
  WorkflowSegmentPicture,
  WorkflowWebhookPicture,
} from '../../components';
import type {FAQ, FeatureTile} from '../../components';
import {WIKI_URI} from '../../lib/constants';
import React from 'react';
import {NextSeo} from 'next-seo';

/*
 * Answers what visitors from the homepage's workflow tile come to check: what
 * starts one, whether it stops once someone converts, and whether it reaches
 * other tools. Conditions read contact fields and event data, not opens
 * (apps/api workflowFields), so nothing here branches on an open.
 */

const tiles: FeatureTile[] = [
  {
    title: 'One event starts it.',
    copy: 'Send an event from your app, like a signup, and that contact starts the workflow on their own.',
    picture: <WorkflowEventPicture />,
  },
  {
    title: 'It stops when it worked.',
    copy: 'Wait for an event like an upgrade, and end the sequence for anyone who does it.',
    picture: <WorkflowExitPicture />,
  },
  {
    title: 'It reaches your other tools.',
    copy: 'A step can call a webhook, so a sequence can update your CRM or your own API.',
    picture: <WorkflowWebhookPicture />,
  },
  {
    title: 'See where everyone is.',
    copy: 'Every contact in a workflow, with the step they are on and whether they are waiting or done.',
    picture: <WorkflowRunsPicture />,
    span: 'half',
  },
  {
    title: 'Starts when someone joins a segment.',
    copy: 'When a contact starts matching a segment, like inactive for 30 days, the workflow starts for them.',
    picture: <WorkflowSegmentPicture />,
    span: 'half',
  },
];

const faqs: FAQ[] = [
  {
    question: 'What can start a workflow?',
    answer:
      'An event from your app, a call to the API, a schedule, or a contact joining or leaving a segment. If your product can make an HTTP request when something happens, it can start a workflow.',
  },
  {
    question: 'Can someone go through a workflow twice?',
    answer:
      'Not by default, which suits onboarding. Turn on re-entry for things like abandoned carts, and limit it to once a day or once a week if the event fires often.',
  },
  {
    question: 'Can a workflow branch?',
    answer:
      'Yes. A condition checks a contact field or the data sent with the event, such as the plan someone is on, and sends each answer down its own path.',
  },
  {
    question: 'What does it cost?',
    answer: 'Workflows are included for everyone. You pay €0.001 per email you send, with unlimited contacts.',
  },
];

const description =
  'Send emails from what people do in your product. One event starts a sequence of emails, waits and conditions, and it stops when the contact does what you wanted.';

export default function WorkflowsFeature() {
  return (
    <>
      <NextSeo
        title="Email Workflow Automation | Plunk"
        description={description}
        canonical="https://www.useplunk.com/features/workflows"
        openGraph={{
          title: 'Email Workflow Automation | Plunk',
          description,
          url: 'https://www.useplunk.com/features/workflows',
          images: [
            {
              url: 'https://www.useplunk.com/api/og?title=Email+Workflow+Automation&tag=Feature',
              alt: 'Plunk Email Workflow Automation',
              width: 1200,
              height: 630,
            },
          ],
        }}
      />

      <Navbar />

      <main className={'text-neutral-800'}>
        <FeatureHero
          title={'Sequences that start in your app.'}
          subtitle={
            'Your app sends one event, like a signup. Plunk sends the welcome, waits a few days and checks what changed before the next email.'
          }
          docsHref={`${WIKI_URI}/workflows`}
          docsLabel={'Workflow docs'}
          artifact={<WorkflowHeroPicture />}
        />

        <FeatureTiles label={'What a workflow does'} tiles={tiles} />

        <FeatureProof
          title={'Same contacts, same templates.'}
          body={
            'Workflows send the templates you already write in Plunk to the contacts you already have. Plunk is open source, and 2,500+ products send with it.'
          }
        />

        <FAQSection faqs={faqs} schemaId={'faq-workflows'} />

        <FeatureCTA
          title={'Build your first workflow.'}
          body={'Create a free account, send one event from your app and watch the first contact go through.'}
        />

        <MoreFeatures current={'/features/workflows'} />
      </main>

      <Footer />
    </>
  );
}
