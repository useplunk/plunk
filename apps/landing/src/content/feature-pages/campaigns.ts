import type {FeaturePageContent} from './types';

/*
 * Answers who gets it, when it goes out, what it did, and whether opt-outs
 * are handled. Test sends go to project members with fields left unfilled
 * (CampaignService.sendTest), so nothing here promises a filled-in test.
 */
export const campaigns = {
  slug: 'campaigns',
  seo: {
    title: 'Email Campaigns & Newsletters for SaaS | Plunk',
    description:
      'Send product updates and newsletters to everyone or to a segment, schedule them and see who opened. €0.001 per email, with unlimited contacts.',
    image: {title: 'Email Campaigns', alt: 'Plunk Email Campaigns'},
  },
  hero: {
    title: 'Send updates to the right people.',
    subtitle:
      'Write it in the same editor as your templates, pick everyone or a segment, and send now or at a set time.',
    docs: {path: '/campaigns', label: 'Campaign docs'},
  },
  tilesLabel: 'What a campaign does',
  tiles: [
    {
      key: 'audience',
      title: 'Everyone, or just a segment.',
      copy: 'Send to your whole list, to a segment that stays up to date, or to a filter for this send only.',
    },
    {
      key: 'schedule',
      title: 'Sends when you say.',
      copy: 'Send now or pick a time, and cancel any time before it goes out.',
      center: true,
    },
    {
      key: 'footer',
      title: 'Unsubscribes handled.',
      copy: 'Plunk adds a footer to every campaign, and anyone who opts out is skipped from then on.',
      bleed: true,
    },
    {
      key: 'loss',
      title: 'See who you lost.',
      copy: 'Unsubscribes, bounces and spam reports for each campaign, with the people behind every number.',
      span: 'half',
    },
    {
      key: 'api',
      title: 'Or send it from code.',
      copy: 'Create, test, schedule and send campaigns through the API, and read the results back.',
      span: 'half',
    },
  ],
  proof: {
    title: 'One list for product and marketing email.',
    body: 'Campaigns go to the contacts your app already creates, so there is no export and no sync. Plunk is open source, and 2,500+ products send with it.',
  },
  faqs: [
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
  ],
  cta: {
    title: 'Send your first campaign.',
    body: 'Create a free account, import your contacts and send yourself a test.',
  },
  markdown: {
    title: 'Email Campaigns',
  },
} as const satisfies FeaturePageContent;
