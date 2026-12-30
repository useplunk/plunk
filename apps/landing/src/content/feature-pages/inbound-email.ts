import type {FeaturePageContent} from './types';

/*
 * Follows receiving-emails.mdx. Plunk records spam, virus, SPF, DKIM and DMARC
 * verdicts but delivers every message, so nothing here says mail is filtered.
 * There is no inbound webhook as such: forwarding is a webhook step in a
 * workflow. Pointing a domain's MX at Plunk replaces any mailbox on it, so the
 * FAQ says to use a subdomain.
 */
export const inboundEmail = {
  slug: 'inbound-email',
  seo: {
    title: 'Inbound Email: Receive Email at Your Domain | Plunk',
    description:
      'Receive email at any address on your domain. The sender becomes a contact, and a workflow can reply, forward the message to your tools or route it. €0.001 per email.',
    image: {title: 'Inbound Email', alt: 'Plunk Inbound Email'},
  },
  hero: {
    title: 'Receive email at your own domain.',
    subtitle:
      'Mail to any address at your domain lands in Plunk, the sender becomes a contact, and a workflow can reply, forward or file it.',
    docs: {path: '/receiving-emails', label: 'Inbound docs'},
  },
  tilesLabel: 'What happens to a message',
  tiles: [
    {
      key: 'addresses',
      title: 'Every address at once.',
      copy: 'One MX record, and support@, billing@ and anything else at the domain arrive.',
    },
    {
      key: 'contact',
      title: 'Senders become contacts.',
      copy: 'Whoever writes in is added or updated, ready for workflows and campaigns.',
    },
    {
      key: 'reply',
      title: 'Reply straight away.',
      copy: 'Each message starts a workflow, which can send an auto-reply.',
    },
    {
      key: 'forward',
      title: 'Forward it to your tools.',
      copy: 'A webhook step sends the sender, subject and body to your help desk, CRM or API.',
      span: 'half',
    },
    {
      key: 'route',
      title: 'Route by address and by checks.',
      copy: 'Branch on who it was sent to, and on the spam, virus, SPF, DKIM and DMARC results Plunk records for every message.',
      span: 'half',
    },
  ],
  proof: {
    title: 'Same contacts, same workflows.',
    body: 'Inbound mail lands on the contacts and workflows you already use for sending, next to the emails you sent them. Plunk is open source, and 2,500+ products send with it.',
  },
  faqs: [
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
        'Yes, up to 10 MB per email, for 90 days. The event lists each file with an address to download it from. The original raw message is not stored.',
    },
    {
      question: 'What does it cost?',
      answer:
        'Each received email counts like a sent one: €0.001, and one with attachments counts as two. You can cap inbound per project so a flood of mail never runs up a bill.',
    },
  ],
  cta: {
    title: 'Point a domain at Plunk.',
    body: 'Create a free account, verify a subdomain and add one MX record.',
  },
  markdown: {
    title: 'Inbound Email',
  },
} as const satisfies FeaturePageContent;
