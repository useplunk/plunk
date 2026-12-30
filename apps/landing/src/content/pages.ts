import {GITHUB_STARS_K, REPO_URL, SIGNUP_HREF, SIGNUP_LABEL, WIKI_URI} from '../lib/constants';

import {CHANGELOG, formatDay, groupByMonth} from './changelog';
import {FEATURE_PAGES, type FeaturePageContent} from './feature-pages';
import {FEATURES, type Feature} from './features';
import type {MarkdownSlug} from './markdown-slugs';

const stop = (title: string) => title.replace(/\.$/, '');

/** A feature page in Markdown, from the same words the page renders. */
function featureMarkdown(page: FeaturePageContent): string {
  return [
    `# ${page.markdown.title} — Plunk`,
    `${page.hero.title} ${page.hero.subtitle}`,
    `[${SIGNUP_LABEL}](${SIGNUP_HREF}) | [${page.hero.docs.label}](${WIKI_URI}${page.hero.docs.path})`,
    '---',
    ...(page.markdown.beforeTiles ? [page.markdown.beforeTiles] : []),
    `## ${page.tilesLabel}`,
    page.tiles.map(tile => `- **${stop(tile.title)}**: ${tile.markdownCopy ?? tile.copy}`).join('\n'),
    `## ${stop(page.proof.title)}`,
    page.proof.body,
    '## FAQ',
    ...page.faqs.map(faq => `**${faq.question}**\n${faq.answer}`),
    '[Home](/index.md) | [Pricing](/pricing)\n',
  ].join('\n\n');
}

function featureMarkdownPages() {
  return Object.fromEntries(
    FEATURES.map(({slug}) => [`features/${slug}` as const, featureMarkdown(FEATURE_PAGES[slug])]),
  ) as Record<`features/${Feature['slug']}`, string>;
}

export const MARKDOWN_PAGES: Record<MarkdownSlug, string> = {
  index: `# Plunk: The Open-Source Email Platform

Transactional email, campaigns and workflows. One contact list, €1 per 1,000 emails.
No credit card needed to start.

[Start for free](https://next-app.useplunk.com/auth/signup) | [Read the docs](https://docs.useplunk.com)

---

## Key facts

| Metric | Value |
|--------|-------|
| Price | €0.001 / email |
| Products sending with Plunk | 2,500+ |
| GitHub stars | ${GITHUB_STARS_K},000+ |
| Contacts | Unlimited, always free |
| Setup time | < 5 minutes |
| License | AGPL-3.0 |

---

## Replace your email stack

Most teams pay for two of these at once.

- [Plunk vs Resend](/vs/resend): One plan for transactional and marketing email, with contacts free.
- [Plunk vs SendGrid](/vs/sendgrid): Campaigns and automation on every account, billed per email.
- [Plunk vs Customer.io](/vs/customerio): Event-driven workflows, sending within minutes of signing up.
- [Plunk vs useSend](/vs/usesend): Both open source. Plunk adds workflows, segments and EU hosting.

[All comparisons](/vs)

---

## 2,500+ products send with Plunk

### First email in five minutes
Add your domain, copy the DNS records, send.

### Pay for what you send
€1 per 1,000 emails. Contacts are free.

### ${GITHUB_STARS_K}K+ stars on GitHub
Open source under AGPL-3.0. Run it yourself whenever you want.

---

## More than an email API

All of it is included, from your first email.

- **One history per contact.** Receipts, campaigns and replies on one timeline.
- **[Campaigns](/features/campaigns).** Send to everyone or one segment, and see who opened.
- **[Audiences that stay current](/features/segments).** Tomorrow's campaign reaches whoever matches tomorrow.
- **[Sequences that start in your product](/features/workflows).** Someone signs up. Plunk sends the welcome, waits three days and checks whether they came back.
- **[Inbound email](/features/inbound-email).** Mail to support@ becomes a contact and can start a workflow.
- **[Email validation](/tools/verify-email).** Catch typos before they bounce.
- **Reputation monitoring.** See why emails didn't arrive, and what to fix.

Also included: a visual and HTML [email editor](/features/email-editor), and [SMTP](/features/smtp) for tools that only take a mail server, like WordPress or Supabase Auth.

---

## Skip the dashboard

Connect Claude, Cursor or any MCP client. Your agent creates the project, adds your domain, writes the templates and builds the workflows. Sign in once and you can reach your first email without opening the dashboard. Anything that sends to several people waits for your approval.

[Explore the MCP server](/features/mcp)

---

## Open source

- **License**: AGPL-3.0
- **Hosting**: EU-hosted, GDPR compliant
- **Deployment**: Self-hostable via Docker Compose

[View on GitHub](https://github.com/useplunk/plunk)

---

## Pricing comparison

**Plunk: €0.001 / email**

A month of 10,000 emails:

| Provider | Monthly price |
|----------|--------------|
| Plunk | €10 |
| Resend | $20 |
| SendGrid | $19.95 |
| Mailchimp | $26.50 |

[Full pricing details](/pricing)

---

## Testimonials

> "We’ve tried all the big email sender services. All of them were expensive and complicated. We wanted a simple, fairly-priced solution, and then we found Plunk. We switched from day one and have never looked back!"
> — Malte Prüser, CEO at Krater.ai

> "Transparent and intuitive UI, extremely easy setup & automation and great support."
> — Artur Czemiel, Founder at GraphQL Editor

> "I’ve been using Plunk for building & sending out marketing emails and genuinely love it!"
> — Joe Ashwell, Founder at UnwindHR

> "I loved the ease of use, beautiful UI and great UX. Everything simply works."
> — Alisson Leal, Founder at Brapi

> "Simple to use, efficient and no regrets!"
> — Noah Di Gesu, Founder at Smoothey

> "Lots of care put into Plunk"
> — Jonni Lundy, Founding Operations Manager at Resend

> "Clean design, easy to understand, fair pricing."
> — Pierre Jacquel, Founder at Landingly

---

## FAQ

**How is Plunk different from other email tools?**
Most email tools do one of transactional email, campaigns or automation, so teams run two side by side. Plunk does all three on one contact list, and the code is open source.

**Do I have to host Plunk myself?**
No. We run it for you in the EU, and that is where most teams start. The code is public, so you can also run it on your own servers.

**Can I use Plunk for transactional email?**
Yes. Signup confirmations, password resets, receipts and any other one-off message go out through the same API and the same verified domains as your campaigns.

**Can I send newsletters and broadcasts?**
Yes. Build a campaign against your whole list or any segment, schedule it, and track opens, clicks and bounces per send.

**Which languages and frameworks does Plunk support?**
Any language that can make an HTTP request can use the REST API. Frameworks with built-in mail, like Laravel, Rails or Django, can send through Plunk by pointing their SMTP settings at it.

**What does Plunk cost?**
There are two plans. The free one covers 1,000 emails a month and carries Plunk branding. The paid one is €0.001 per email with no branding and no feature tiers. Contacts are unlimited on both, so storing a million you never mail costs nothing.

---

Start sending in 5 minutes. Create an account, verify your domain and send. No credit card needed to start.

[Start for free](https://next-app.useplunk.com/auth/signup) | [Read the docs](https://docs.useplunk.com)
`,

  pricing: `# Plunk Pricing

Free plan: 1,000 emails/month. Paid plan: €0.001/email. Unlimited contacts, no hidden fees.

---

## Plans

### Free

**1,000 emails / month**. No credit card required.

Includes:
- Transactional email and SMTP
- Campaigns and newsletters
- Event-triggered workflows
- Dynamic segments
- Inbound email
- MCP server for AI agents
- Custom domains and tracking
- Unlimited contacts
- A Plunk badge on every email (removed on paid)

[Start for free](https://next-app.useplunk.com/auth/signup)

---

### Pay as you grow

**€0.001 / email**. No base fee.

Billed monthly for what you send. Includes everything in Free, plus:
- No Plunk badge
- No monthly send limit
- Spend limits per email type

[Get started](https://next-app.useplunk.com/auth/signup)

---

## Every feature, every plan

No feature tiers, no add-ons, no surprises.

### Sending
- Transactional email
- Campaigns and newsletters
- SMTP relay
- Custom domains with DKIM
- Open and click tracking

### Audience
- Unlimited contacts
- Dynamic segments
- Email validation
- Unsubscribe handling
- Inbound email

### Automation
- Event-triggered workflows
- Delays and conditions
- Webhook steps
- Segment entry triggers

### Building
- Visual and HTML editor
- REST API
- MCP server for agents
- Open source, self-hostable

---

## Self-hostable

Run it on your own infrastructure. The same code under AGPL-3.0, on your own servers. You pay for the server and for Amazon SES.

[View on GitHub](https://github.com/useplunk/plunk)

---

## Frequently asked questions

### What counts as an email?
Every email Plunk sends, whether it is transactional, part of a campaign or sent by a workflow, and every email you receive. An email with attachments counts as two. Emails that fail or are cancelled before sending are not billed.

### Do contacts cost anything?
No. You can store as many contacts as you like on either plan, and you pay only for email.

### Is there a monthly fee?
No. On the paid plan you pay €0.001 for each email and nothing else.

### Can I limit what I spend?
Yes. Set a monthly limit for transactional, campaign and workflow email in your project settings, and a separate cap for inbound email.

### What is different on the free plan?
It includes 1,000 emails a month, and each email carries a small Plunk badge. The features are the same.

---

Start sending in 5 minutes. Start free. No credit card required.

[Start for free](https://next-app.useplunk.com/auth/signup) | [Self-host for free](https://github.com/useplunk/plunk)
`,

  ...featureMarkdownPages(),
  changelog: changelogMarkdown(),
};

/** Built from the same data as /changelog, so the two cannot drift apart. */
function changelogMarkdown() {
  const months = groupByMonth(CHANGELOG).map(month => {
    const lines = month.entries.map(entry => {
      const title = entry.href ? `[${entry.title}](${entry.href})` : entry.title;
      return `- **${title}** (${formatDay(entry.date)}): ${entry.description}`;
    });
    return `## ${month.label}\n\n${lines.join('\n')}`;
  });

  return `# Changelog | Plunk

Features and improvements we have shipped, newest first. Plunk is open source, so the full commit history is on GitHub: ${REPO_URL}/commits/next

${months.join('\n\n')}

[Pricing](/pricing) | [Documentation](${WIKI_URI})
`;
}
