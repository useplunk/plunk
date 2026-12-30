import type {FeaturePageContent} from './types';

/*
 * Most visitors come from search looking for the settings, so the hero shows
 * them. Limits are apps/smtp's defaults: 5 recipients per message
 * (MAX_RECIPIENTS) and 10 MB of attachments (MAX_ATTACHMENT_SIZE_MB).
 */
export const smtp = {
  slug: 'smtp',
  seo: {
    title: 'SMTP Server for Transactional Email | Plunk',
    description:
      'Send email through Plunk from WordPress, Supabase Auth, Nodemailer or any SMTP client. Four settings, the same tracking as the API and €0.001 per email.',
    image: {title: 'SMTP Server', alt: 'Plunk SMTP Server'},
  },
  hero: {
    title: 'Send from any SMTP client.',
    subtitle:
      'WordPress, Supabase Auth, Nodemailer or an app you can’t change: enter four settings and its email goes out through Plunk.',
    docs: {path: '/verifying-domains', label: 'Set up your domain'},
  },
  tilesLabel: 'What you get over SMTP',
  tiles: [
    {
      key: 'tracking',
      title: 'Tracked like the API.',
      copy: 'SMTP mail goes out the same way as API mail, so opens, clicks and bounces show up on the contact.',
    },
    {
      key: 'key',
      title: 'A key that can only send.',
      copy: 'Give WordPress a key that can send email and nothing else, from the domains you pick.',
    },
    {
      key: 'attachment',
      title: 'Attachments included.',
      copy: 'Invoices and other files go through as they are, up to 10 MB per email.',
    },
    {
      key: 'clients',
      title: 'Works with what you already run.',
      copy: 'Anything that can send through a mail server can send through Plunk.',
      markdownCopy:
        'Anything that can send through a mail server can send through Plunk, such as WordPress, Supabase Auth, Nodemailer, Laravel, Django, Ghost, n8n and Rails.',
      span: 'full',
    },
  ],
  proof: {
    title: 'One bill for every route.',
    body: 'SMTP, the API and campaigns use the same domains and contacts, at the same price. Plunk is open source, and 2,500+ products send with it.',
  },
  faqs: [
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
  ],
  cta: {
    title: 'Point your app at Plunk.',
    body: 'Create a free account, verify your domain and paste the settings.',
  },
  markdown: {
    title: 'SMTP',
    beforeTiles: `## Settings

- **Host**: \`next-smtp.useplunk.com\`
- **Port**: 465 (TLS) or 587 (STARTTLS)
- **Username**: \`plunk\`
- **Password**: a secret key from your project (\`sk_...\`)`,
  },
} as const satisfies FeaturePageContent;
