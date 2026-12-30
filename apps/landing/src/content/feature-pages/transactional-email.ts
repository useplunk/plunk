import type {FeaturePageContent} from './types';

/*
 * Answers how to send, what happened to each email, and what goes wrong at
 * scale. A reused retry key is refused with 409 and nothing is sent again
 * (middleware/idempotency.ts, kept 24 hours); the original response is not
 * replayed, so the copy only promises "won't send it again". Webhooks are a
 * workflow step (webhooks.mdx), and the copy says so.
 */
export const transactionalEmail = {
  slug: 'transactional-email',
  seo: {
    title: 'Transactional Email API for Developers | Plunk',
    description:
      'Send password resets, receipts and alerts with one API call. Templates, a record of every email, scheduling and SMTP, at €0.001 per email.',
    image: {title: 'Transactional Email API', alt: 'Plunk Transactional Email API'},
  },
  hero: {
    title: 'Send email with one API call.',
    subtitle:
      'Password resets, receipts and alerts: send a template by ID with the data that fills it, and see when each one is delivered, opened or bounced. €0.001 per email.',
    docs: {path: '/transactional-emails', label: 'API docs'},
  },
  tilesLabel: 'What you get',
  tiles: [
    {
      key: 'record',
      title: 'Every email has a record.',
      copy: 'See when each one was sent, delivered, opened, clicked or bounced, on the email and on the contact.',
    },
    {
      key: 'retry',
      title: 'Retry without sending twice.',
      copy: 'Retry a request with the same key and Plunk won’t send it again, so a timeout never emails a customer twice.',
    },
    {
      key: 'later',
      title: 'Later, or at most once a day.',
      copy: 'Schedule an email up to 30 days ahead, or let a usage warning go out once per window. The repeats are skipped and not billed.',
    },
    {
      key: 'bounce',
      title: 'Bounces reach your systems.',
      copy: 'A bounce, complaint or delivery can start a workflow that calls your webhook, so your app knows straight away.',
      span: 'half',
    },
    {
      key: 'unsubscribed',
      title: 'Unsubscribes never block a password reset.',
      copy: 'Transactional sends reach every contact. Templates you mark as marketing skip anyone who opted out.',
      span: 'half',
    },
  ],
  proof: {
    title: 'Every send builds your contact list.',
    body: 'Every address you send to becomes a contact, so the same people can get campaigns and workflows later without an import. Plunk is open source, and 2,500+ products send with it.',
  },
  faqs: [
    {
      question: 'Which languages and frameworks can I use?',
      answer:
        'Anything that can make an HTTP request, from Node.js and Python to PHP, Ruby and Go. If your framework already sends over SMTP, point it at Plunk’s SMTP server instead and change nothing else.',
    },
    {
      question: 'Do transactional emails respect unsubscribes?',
      answer:
        'No, and that is on purpose: a password reset should not depend on a newsletter preference. Emails sent with a subject and body, or with a transactional template, reach every contact. A template marked as marketing is not sent to anyone who unsubscribed.',
    },
    {
      question: 'Can I use SMTP instead of the API?',
      answer:
        'Yes. Plunk runs an SMTP server with the same tracking and the same price, for apps and tools that already send over SMTP.',
    },
    {
      question: 'What does it cost?',
      answer:
        'Every email is €0.001, with no monthly fee and unlimited contacts. Transactional, campaign and workflow emails all count the same way.',
    },
    {
      question: 'Where is my data stored?',
      answer:
        'Plunk Cloud stores contacts, templates and email history in the EU, in Germany. Plunk is also open source, so you can run the same platform on your own servers.',
    },
  ],
  cta: {
    title: 'Send your first email.',
    body: 'Create a free account, verify your domain and send from your app with one API call.',
  },
  markdown: {
    title: 'Transactional Email API',
  },
} as const satisfies FeaturePageContent;
