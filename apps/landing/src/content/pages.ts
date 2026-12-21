import {CHANGELOG, formatDay, groupByMonth} from './changelog';
import type {MarkdownSlug} from './markdown-slugs';

export const MARKDOWN_PAGES: Record<MarkdownSlug, string> = {
  index: `# Plunk — The Open-Source Email Platform

Transactional emails, marketing campaigns, and workflow automation — in one platform.
Self-hostable, €0.001 per email, no contact limits.

[Get started free](https://next-app.useplunk.com/auth/signup) | [Read the docs](https://docs.useplunk.com)

---

## Key facts

| Metric | Value |
|--------|-------|
| Price | €0.001 / email |
| GitHub stars | 5,000+ |
| Contacts | Unlimited, always free |
| Setup time | < 5 minutes |
| License | AGPL-3.0 |

---

## Replace your email stack

One tool in place of Resend, SendGrid, Mailchimp, Customer.io, and Mailgun.

- [Plunk vs Resend](/vs/resend)
- [Plunk vs SendGrid](/vs/sendgrid)
- [Plunk vs Mailchimp](/vs/mailchimp)
- [Plunk vs Customer.io](/vs/customerio)
- [Plunk vs Mailgun](/vs/mailgun)

---

## Why Plunk

### Setup — < 5 min
Most email platforms take days to configure. Plunk is running in under five minutes — domain, DKIM, and first send included.

### Pricing — 0 limits
Other platforms charge more as your list grows. Plunk stores unlimited contacts for free and bills only on send.

### Ownership — AGPL-3.0
Closed-source platforms own your stack. Plunk is fully inspectable, forkable, and self-hostable on your own infra.

---

## Features

### Workflow Automation
Visual builder for complex email sequences with triggers, delays, and conditional logic. No code required.

### Dynamic Segments
Real-time audience segmentation based on contact data and behavior.

### Campaign Management
Broadcast emails with scheduling and performance tracking.

### Analytics
Detailed metrics on opens, clicks, bounces, and conversions across campaigns.

### Inbound Email
Receive and process incoming emails with webhook notifications.

### Custom Domains
Brand consistency with DKIM authentication and custom sending domains.

---

## Data model

Every interaction flows into a single contact record — transactional, campaign, and workflow events unified in one source of truth.

- **Transactional** — Receipts, password resets, event-driven sends
- **Campaigns** — Newsletters, product launches, announcements
- **Workflows** — Onboarding sequences, drip campaigns

---

## Open source

- **License**: AGPL-3.0
- **Hosting**: EU-hosted, GDPR compliant
- **Deployment**: Self-hostable via Docker Compose
- **Community**: 5,000+ GitHub stars

[View on GitHub](https://github.com/useplunk/plunk)

---

## Pricing comparison

**Plunk: €0.001 / email**

| Provider | Price / email |
|----------|--------------|
| Plunk | €0.001 |
| Mailgun | $0.003 |
| SendGrid | $0.002 |
| Mailchimp | $0.004 |

*Based on plans matching Plunk at 10,000 emails per month. Other providers' prices are as published in USD.*

[Full pricing details](/pricing)

---

## Testimonials

> "Transparent and intuitive UI, extremely easy setup & automation and great support."
> — Artur Czemiel, Founder at GraphQL Editor

> "I've been using Plunk for building & sending out marketing emails and genuinely love it!"
> — Joe Ashwell, Founder at UnwindHR

> "I loved the ease of use, beautiful UI and great UX. Everything simply works."
> — Alisson Leal, Founder at Brapi

> "Clean design, easy to understand, fair pricing."
> — Pierre Jacquel, Founder at Landingly

> "Simple to use, efficient and no regrets!"
> — Noah Di Gesu, Founder at Smoothey

> "Lots of care put into Plunk"
> — Jonni Lundy, Founding Operations Manager at Resend

---

## FAQ

**How is Plunk different from other email automation tools?**
Plunk is built for SaaS businesses, indie hackers, and developers. Create complex automated email flows and trigger them from anywhere through a single API call.

**Can I use Plunk for transactional emails?**
Yes. Plunk handles transactional emails — sign-ups, cancellations, plan changes — alongside marketing emails in the same platform.

**Can I use Plunk for newsletters?**
Yes. Plunk lets you send newsletters and broadcast emails to your full list or any segment.

**What programming languages does Plunk support?**
Any language capable of HTTP requests. Plunk provides a REST API that works with any HTTP client, plus SMTP for frameworks that already send mail.

**How much does Plunk cost?**
Free plan includes 1,000 emails/month. Paid plan is €0.001 per email with no contact limits.

---

Start sending in 5 minutes. Free plan available. No contact limits, no surprises.

[Create free account](https://next-app.useplunk.com/auth/signup) | [Read the docs](https://docs.useplunk.com)
`,

  pricing: `# Plunk Pricing — Simple, Transparent

Free plan: 1,000 emails/month. Paid plan: €0.001/email. Unlimited contacts, no hidden fees.

---

## Plans

### Free forever

**1,000 emails / month** — No credit card required

Includes:
- Transactional emails
- Workflow automation
- Campaign broadcasts
- Inbound email
- Email validation
- Custom domains
- Click & open tracking
- Unlimited contacts
- Plunk branding on emails (removed on paid)

[Start for free](https://next-app.useplunk.com/auth/signup)

---

### Pay as you grow

**€0.001 / email** — No base fee

Includes everything in Free, plus:
- No Plunk branding
- Monthly spend cap
- Unlimited emails

[Get started](https://next-app.useplunk.com/auth/signup)

---

## Every feature, every plan

No feature tiers, no add-ons, no surprises.

| Feature | Description |
|---------|-------------|
| Transactional emails | API and SMTP delivery for receipts, password resets, and event-driven email. |
| Workflow automation | Event-triggered sequences with delays, conditions, and branching logic. |
| Campaign broadcasts | Send newsletters and announcements to your full list or a targeted segment. |
| Inbound email | Receive email on your domain and get every message delivered to your app as a webhook. |
| Email validation | Catch typos, disposable domains, and missing MX records before you send. |
| Unlimited contacts | Store as many contacts as you need. Growing your list never costs more. |
| Full API access | REST API and SMTP, usable from any language. |
| Custom domains | Send from your own domain with DKIM, SPF, and DMARC set up automatically. |
| Audience segmentation | Dynamic segments built on behavior, attributes, and engagement data. |
| Analytics & tracking | Opens, clicks, bounces, and unsubscribes. Real data, no guessing. |
| Open source | AGPL-3.0 licensed. Inspect the code, self-host it, or contribute. |

---

## Self-host for free

Run Plunk on your own infrastructure — full data ownership, no per-email costs, GDPR compliance by default.
Deploy with Docker Compose in minutes.

[View on GitHub](https://github.com/useplunk/plunk)

---

Start sending in 5 minutes. Free plan, no credit card required.

[Create free account](https://next-app.useplunk.com/auth/signup) | [Self-host for free](https://github.com/useplunk/plunk)
`,

  'features/workflows': `# Workflow Automation — Plunk

Visual builder for complex email sequences with triggers, delays, and conditional logic. No code required.

[Get started free](https://next-app.useplunk.com/auth/signup) | [Documentation](https://docs.useplunk.com)

---

## What are workflows?

Workflows are automated email sequences that trigger based on events in your application. Define who receives emails, when they receive them, and what conditions must be met — all without writing code.

## Key capabilities

- **Event-triggered**: Start workflows from any API event
- **Delays**: Wait minutes, hours, or days between steps
- **Conditional branching**: Branch paths based on contact data or behavior
- **Visual builder**: Drag-and-drop interface, no code required
- **Unlimited steps**: As complex as your use case demands

## Use cases

- **Onboarding sequences**: Welcome new users and guide them to activation
- **Drip campaigns**: Nurture leads over time with educational content
- **Re-engagement**: Win back inactive contacts automatically
- **Lifecycle emails**: Upgrades, renewals, cancellations

[Home](/index.md) | [Pricing](/pricing)
`,

  'features/segments': `# Dynamic Segments — Plunk

Real-time audience segmentation based on contact data and behavior.

[Get started free](https://next-app.useplunk.com/auth/signup)

---

## What are segments?

Segments are dynamic groups of contacts that update automatically as contact data changes. Target campaigns and workflows to exactly the right audience without manual list management.

## Capabilities

- **Attribute-based**: Filter by any contact property
- **Behavior-based**: Segment by email opens, clicks, and engagement
- **Real-time**: Segments update instantly as contact data changes
- **Combinable**: AND/OR logic for complex targeting
- **Unlimited contacts**: No per-segment contact limits

[Home](/index.md) | [Pricing](/pricing)
`,

  'features/inbound-email': `# Inbound Email — Plunk

Receive and process incoming emails with webhook notifications.

[Get started free](https://next-app.useplunk.com/auth/signup)

---

## What is inbound email?

Inbound email lets your application receive emails sent to your Plunk domain. When a message arrives, Plunk parses it and delivers the content to your webhook endpoint in real time.

## Capabilities

- **Webhook delivery**: Parsed email payload posted to your endpoint
- **Security checks**: Spam, virus, SPF, DKIM and DMARC results on every message
- **Custom addresses**: Route different addresses to different webhooks
- **Workflow triggers**: Start an automation from any inbound message

[Home](/index.md) | [Pricing](/pricing)
`,

  'features/email-editor': `# Email Editor — Plunk

Design emails visually or write the HTML yourself, in one editor.

[Get started free](https://next-app.useplunk.com/auth/signup)

---

## What is the email editor?

Plunk's email editor opens every template two ways: as a visual page you type in, or as the HTML behind it. Switch at any time. Markup the visual editor can't show stays in code mode, so your code is never rewritten.

## Capabilities

- **Visual and HTML**: Switch any time without losing your markup
- **Variables**: Pick a contact field from a list, with a fallback for when it is empty
- **Preview as any contact**: See exactly what one person will receive
- **Three screen widths**: Check desktop, tablet and mobile before sending
- **Reusable templates**: The same template backs an API call, a workflow step and a campaign

[Home](/index.md) | [Pricing](/pricing)
`,

  'features/smtp': `# SMTP — Plunk

Send emails through Plunk using standard SMTP — no API changes required.

[Get started free](https://next-app.useplunk.com/auth/signup)

---

## SMTP access

Plunk provides SMTP credentials so you can send emails from any application or framework that supports standard SMTP. Drop in your Plunk credentials and start sending immediately — no code changes needed beyond configuration.

## Details

- **Host**: SMTP endpoint provided in your dashboard
- **Port**: 587 (TLS) or 465 (SSL)
- **Authentication**: Username \`plunk\`, and a secret key from your project as the password. Limit the key to sending email and to the domains it may send from.
- **Compatible with**: Any language, framework, or tool that supports SMTP

[Home](/index.md) | [Pricing](/pricing) | [Documentation](https://docs.useplunk.com)
`,

  'features/mcp': `# MCP Server — Plunk

Connect Plunk to Claude, Cursor, and any Model Context Protocol client by signing in. Tools for transactional email, contacts, segments, campaigns, workflows, domains, and projects.

[Get started free](https://next-app.useplunk.com/auth/signup) | [Documentation](https://docs.useplunk.com/mcp-server)

---

## Setup

Add this address to any app that connects to remote MCP servers, then approve it in your browser. You choose which projects the app can use, whether it can make changes, and whether it can create projects.

\`\`\`
https://mcp.useplunk.com/mcp
\`\`\`

In Claude, add it under Settings → Connectors. In Claude Code, run this, then type \`/mcp\` to sign in:

\`\`\`bash
claude mcp add --transport http plunk https://mcp.useplunk.com/mcp
\`\`\`

### With a secret key

Any other client runs the \`@plunk/mcp\` package with a secret key (\`sk_plunk_…\`). Create one in Settings → General → API keys, with only the permissions the agent needs, and add it to your MCP config:

\`\`\`json
{
  "mcpServers": {
    "plunk": {
      "command": "npx",
      "args": ["-y", "@plunk/mcp"],
      "env": {
        "PLUNK_API_KEY": "sk_your_key"
      }
    }
  }
}
\`\`\`

Self-hosting? Set \`MCP_URI\` on your instance to sign in through your own address, or set \`PLUNK_API_URL\` to your own API domain for the package.

## Tools

**Read-only** — the only tools registered when \`PLUNK_READ_ONLY=true\`: \`plunk_list_contacts\`, \`plunk_get_contact\`, \`plunk_get_email\`, \`plunk_verify_email\`, \`plunk_list_templates\`, \`plunk_list_campaigns\`, \`plunk_get_campaign\`, \`plunk_get_campaign_stats\`, \`plunk_list_segments\`, \`plunk_list_domains\`, \`plunk_check_domain\`, \`plunk_list_projects\`, \`plunk_get_setup_status\`, \`plunk_list_workflows\`, \`plunk_get_workflow\`, \`plunk_check_workflow\`, \`plunk_list_workflow_fields\`, \`plunk_list_workflow_executions\`, \`plunk_get_workflow_execution\`

**Writing**: \`plunk_create_contact\`, \`plunk_update_contact\`, \`plunk_subscribe_contact\`, \`plunk_unsubscribe_contact\`, \`plunk_delete_contact\`, \`plunk_send_email\`, \`plunk_reschedule_email\`, \`plunk_cancel_email\`, \`plunk_track_event\`, \`plunk_create_template\`, \`plunk_create_campaign\`, \`plunk_test_campaign\`, \`plunk_send_campaign\`, \`plunk_cancel_campaign\`, \`plunk_create_segment\`, \`plunk_add_domain\`, \`plunk_create_project\`, \`plunk_create_workflow\`, \`plunk_update_workflow\`, \`plunk_duplicate_workflow\`, \`plunk_delete_workflow\`, \`plunk_add_workflow_step\`, \`plunk_add_workflow_steps\`, \`plunk_update_workflow_step\`, \`plunk_delete_workflow_step\`, \`plunk_connect_workflow_steps\`, \`plunk_disconnect_workflow_steps\`, \`plunk_set_workflow_enabled\`, \`plunk_start_workflow_execution\`, \`plunk_cancel_workflow_executions\`

The project tools and \`plunk_add_domain\` exist only when you sign in, since a secret key belongs to one project.

Workflows are created disabled. The agent adds steps (emails, delays, yes/no and multi-branch conditions), and \`plunk_check_workflow\` reports anything that would fail at run time; enabling is refused while such errors remain.

## Safety

- **Sends ask you first.** Sending a campaign, or an email to more than one recipient, prompts you and shows the recipient count. Enabling a workflow that sends email asks too. The confirmation comes from you through your MCP client, not from the model.
- **Read-only mode is structural.** Choose Read only when you sign in, or set \`PLUNK_READ_ONLY=true\` with a key, and the mutating tools are never registered, so they cannot be invoked at all.
- **You pick the projects.** Grant every project or only some, and disconnect an app at any time under Account → Connected apps.
- **Account actions are out of reach.** Billing, project deletion, team members and API keys require a dashboard session, so no tool can touch them.

[Home](/index.md) | [Pricing](/pricing) | [Documentation](https://docs.useplunk.com/mcp-server)
`,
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

Features and improvements we have shipped, newest first. Plunk is open source, so the full commit history is on GitHub: https://github.com/useplunk/plunk/commits/next

${months.join('\n\n')}

[Pricing](/pricing) | [Documentation](https://docs.useplunk.com)
`;
}
