import {CHANGELOG, formatDay, groupByMonth} from './changelog';
import type {MarkdownSlug} from './markdown-slugs';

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
| GitHub stars | 5,000+ |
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

### 5K+ stars on GitHub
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

  'features/transactional-email': `# Transactional Email API — Plunk

Send email with one API call. Password resets, receipts and alerts: send a template by ID with the data that fills it, and see when each one is delivered, opened or bounced. €0.001 per email.

[Start for free](https://next-app.useplunk.com/auth/signup) | [API docs](https://docs.useplunk.com/transactional-emails)

---

## What you get

- **Every email has a record**: See when each one was sent, delivered, opened, clicked or bounced, on the email and on the contact.
- **Retry without sending twice**: Retry a request with the same key and Plunk won't send it again, so a timeout never emails a customer twice.
- **Later, or at most once a day**: Schedule an email up to 30 days ahead, or let a usage warning go out once per window. The repeats are skipped and not billed.
- **Bounces reach your systems**: A bounce, complaint or delivery can start a workflow that calls your webhook, so your app knows straight away.
- **Unsubscribes never block a password reset**: Transactional sends reach every contact. Templates you mark as marketing skip anyone who opted out.

## Every send builds your contact list

Every address you send to becomes a contact, so the same people can get campaigns and workflows later without an import. Plunk is open source, and 2,500+ products send with it.

## FAQ

**Which languages and frameworks can I use?**
Anything that can make an HTTP request, from Node.js and Python to PHP, Ruby and Go. If your framework already sends over SMTP, point it at Plunk's SMTP server instead and change nothing else.

**Do transactional emails respect unsubscribes?**
No, and that is on purpose: a password reset should not depend on a newsletter preference. Emails sent with a subject and body, or with a transactional template, reach every contact. A template marked as marketing is not sent to anyone who unsubscribed.

**Can I use SMTP instead of the API?**
Yes. Plunk runs an SMTP server with the same tracking and the same price, for apps and tools that already send over SMTP.

**What does it cost?**
Every email is €0.001, with no monthly fee and unlimited contacts. Transactional, campaign and workflow emails all count the same way.

**Where is my data stored?**
Plunk Cloud stores contacts, templates and email history in the EU, in Germany. Plunk is also open source, so you can run the same platform on your own servers.

[Home](/index.md) | [Pricing](/pricing)
`,

  'features/campaigns': `# Email Campaigns — Plunk

Send updates to the right people. Write it in the same editor as your templates, pick everyone or a segment, and send now or at a set time.

[Start for free](https://next-app.useplunk.com/auth/signup) | [Campaign docs](https://docs.useplunk.com/campaigns)

---

## What a campaign does

- **Everyone, or just a segment**: Send to your whole list, to a segment that stays up to date, or to a filter for this send only.
- **Sends when you say**: Send now or pick a time, and cancel any time before it goes out.
- **Unsubscribes handled**: Plunk adds a footer to every campaign, and anyone who opts out is skipped from then on.
- **See who you lost**: Unsubscribes, bounces and spam reports for each campaign, with the people behind every number.
- **Or send it from code**: Create, test, schedule and send campaigns through the API, and read the results back.

## One list for product and marketing email

Campaigns go to the contacts your app already creates, so there is no export and no sync. Plunk is open source, and 2,500+ products send with it.

## FAQ

**What is the difference between a campaign and a workflow?**
A campaign is one email to many people at once, like a product update. A workflow sends to one person at a time, when they do something in your product.

**Can I send a test first?**
Yes. Send a test to anyone on your project before the campaign goes out.

**Can I send campaigns from code?**
Yes. The API can create a campaign, send a test, schedule or send it, and read its results.

**What does it cost?**
Campaigns are included for everyone. You pay €0.001 per email you send, with unlimited contacts, so a large list you rarely mail costs nothing to keep.

[Home](/index.md) | [Pricing](/pricing)
`,

  'features/workflows': `# Workflow Automation — Plunk

Sequences that start in your app. Your app sends one event, like a signup. Plunk sends the welcome, waits a few days and checks what changed before the next email.

[Start for free](https://next-app.useplunk.com/auth/signup) | [Workflow docs](https://docs.useplunk.com/workflows)

---

## What a workflow does

- **One event starts it**: Send an event from your app, like a signup, and that contact starts the workflow on their own.
- **It stops when it worked**: Wait for an event like an upgrade, and end the sequence for anyone who does it.
- **It reaches your other tools**: A step can call a webhook, so a sequence can update your CRM or your own API.
- **See where everyone is**: Every contact in a workflow, with the step they are on and whether they are waiting or done.
- **Starts when someone joins a segment**: When a contact starts matching a segment, like inactive for 30 days, the workflow starts for them.

## Same contacts, same templates

Workflows send the templates you already write in Plunk to the contacts you already have. Plunk is open source, and 2,500+ products send with it.

## FAQ

**What can start a workflow?**
An event from your app, a call to the API, a schedule, or a contact joining or leaving a segment. If your product can make an HTTP request when something happens, it can start a workflow.

**Can someone go through a workflow twice?**
Not by default, which suits onboarding. Turn on re-entry for things like abandoned carts, and limit it to once a day or once a week if the event fires often.

**Can a workflow branch?**
Yes. A condition checks a contact field or the data sent with the event, such as the plan someone is on, and sends each answer down its own path.

**What does it cost?**
Workflows are included for everyone. You pay €0.001 per email you send, with unlimited contacts.

[Home](/index.md) | [Pricing](/pricing)
`,

  'features/segments': `# Segments — Plunk

Group contacts by what they do. Filter on plan, events and email activity, like Pro users who haven't opened an email in 30 days. Use the group as a campaign audience, or let joining it start a workflow.

[Start for free](https://next-app.useplunk.com/auth/signup) | [Segment docs](https://docs.useplunk.com/segments)

---

## What a segment does

- **Filter on what they did**: Contact fields, events from your app and email activity, with windows like "in the last 14 days".
- **Joining starts a workflow**: Turn on membership tracking, and a contact who joins or leaves can start a workflow for them.
- **Send a campaign to it**: Pick the segment as the audience, and the campaign goes to exactly that group.
- **And, or, and groups**: Combine conditions, nest groups, or build on another segment: Pro users who opened or clicked in the last 14 days.
- **Or keep a list by hand**: Static segments hold a fixed group, like beta testers or event attendees. Add and remove people in the dashboard or through the API.

## Built on the contacts you already send to

Every email and event in Plunk is already on the contact, so segments need no import and no sync. Plunk is open source, and 2,500+ products send with it.

## FAQ

**How up to date is a segment?**
Plunk recalculates membership in the background, so the count can trail by a few minutes. Refresh it from the dashboard or the API when you need the exact number.

**What can I filter on?**
The contact's email, subscription and sign-up date, any field you store on the contact, events your app tracks, email activity such as opens, clicks and bounces, and membership of another segment.

**What is the difference between a dynamic and a static segment?**
A dynamic segment follows its filters, so people join and leave as their data changes. A static segment only changes when you add or remove someone, in the dashboard or through the API.

**What does it cost?**
Segments are included for everyone, with unlimited contacts. You pay €0.001 per email you send, and nothing for the contacts you keep.

[Home](/index.md) | [Pricing](/pricing)
`,

  'features/scheduling-and-throttling': `# Scheduling and Throttling — Plunk

Send it later, or once a day at most. Add a time to hold an email for up to 30 days, or a window to send it once per period and skip the repeats. Both are fields on the send call you already make.

[Start for free](https://next-app.useplunk.com/auth/signup) | [Read the guide](https://docs.useplunk.com/throttling)

---

## Example

\`\`\`json
POST /v1/send
{
  "to": "ana@acme.com",
  "template": "your-template-id",
  "delivery": { "throttle": "24h" }
}
\`\`\`

Use \`"delivery": { "at": "2027-01-15T09:00:00Z" }\` to schedule instead. A throttled call returns \`"status": "throttled"\` with \`nextAllowedAt\`.

## What you can do

- **Hold it for later**: Add a time up to 30 days ahead, and what you scheduled is what goes out.
- **Move it or cancel it**: Until it goes out, move it with the API or cancel it from the dashboard.
- **Skipped sends cost nothing**: Call it on every request. A recipient gets one email per window, and the skipped calls aren't billed or stored.
- **Per organisation, or for the whole team**: Hold a usage warning per organisation, or send an outage alert to the on-call team once an hour.
- **Workflows too**: Set "At most once per period" on who can enter a workflow, and repeated events start nothing.

## Same send call, same price

Scheduling and throttling are included for everyone, and a skipped send is never billed. Plunk is open source, and 2,500+ products send with it.

## FAQ

**What if two requests arrive at the same moment?**
Only one of them sends. The other is answered as throttled, so a burst of calls still means one email.

**What if someone unsubscribes while a marketing email waits?**
Plunk checks again when the time comes. A marketing email to someone who unsubscribed in the meantime is cancelled instead of sent.

**Can I schedule further than 30 days ahead?**
Not on a single send. For anything further out, or anything with conditions, use a workflow with a wait step.

**How is this different from retrying with the same key?**
A retry key makes one request safe to repeat. A throttle spaces out many different requests for the same notification. You can use both on the same call.

**What does it cost?**
Scheduling and throttling are included for everyone. A scheduled email costs €0.001 when it goes out, and a throttled send costs nothing.

[Home](/index.md) | [Pricing](/pricing)
`,

  'features/inbound-email': `# Inbound Email — Plunk

Receive email at your own domain. Mail to any address at your domain lands in Plunk, the sender becomes a contact, and a workflow can reply, forward or file it.

[Start for free](https://next-app.useplunk.com/auth/signup) | [Inbound docs](https://docs.useplunk.com/receiving-emails)

---

## What happens to a message

- **Every address at once**: One MX record, and support@, billing@ and anything else at the domain arrive.
- **Senders become contacts**: Whoever writes in is added or updated, ready for workflows and campaigns.
- **Reply straight away**: Each message starts a workflow, which can send an auto-reply.
- **Forward it to your tools**: A webhook step sends the sender, subject and body to your help desk, CRM or API.
- **Route by address and by checks**: Branch on who it was sent to, and on the spam, virus, SPF, DKIM and DMARC results Plunk records for every message.

## Same contacts, same workflows

Inbound mail lands on the contacts and workflows you already use for sending, next to the emails you sent them. Plunk is open source, and 2,500+ products send with it.

## FAQ

**Will this break my existing mailbox?**
It would if you point your main domain at Plunk: a domain has one place its mail goes, so Google Workspace or Microsoft 365 would stop receiving. Use a subdomain such as support.acme.com for Plunk and keep your mailbox where it is.

**Is spam filtered out?**
Plunk checks every message for spam and viruses, and records its SPF, DKIM and DMARC results, but delivers everything. Your workflow drops what fails with one condition.

**Are attachments kept?**
No. Plunk keeps the sender, the recipients, the subject and the cleaned-up body. Attachments and the original raw message are not stored.

**What does it cost?**
Each received email counts like a sent one: €0.001. You can cap inbound per project so a flood of mail never runs up a bill.

[Home](/index.md) | [Pricing](/pricing)
`,

  'features/email-editor': `# Email Editor — Plunk

Write it visually, or paste your HTML. Templates and campaigns share one editor. Personalise with your contact data and see what each person gets before it sends.

[Start for free](https://next-app.useplunk.com/auth/signup) | [Template docs](https://docs.useplunk.com/template-language)

---

## What the editor does

- **Bring your own HTML**: Paste what React Email, MJML or your designer made. The HTML mode keeps it exactly as you wrote it.
- **Copy changes without a deploy**: Your code sends the template. The words live in Plunk, where whoever writes your emails can change them.
- **See it as they will**: Preview the email as any contact, at phone, tablet or desktop width.
- **Different content for different contacts**: Show a block only to some people, pick a version per plan, or repeat a section for each item in a list.

## One editor for every email

Receipts from your API, steps in a workflow and campaigns to your list are all written here, with the same contact fields. Plunk is open source, and 2,500+ products send with it.

## FAQ

**Can I use HTML from React Email or MJML?**
Yes. Paste the rendered HTML into the HTML mode and it stays as you wrote it. If you switch to the visual mode, the editor warns you first, because the visual mode only keeps simple formatting.

**Is there a drag-and-drop layout builder?**
No. The visual mode is for writing: headings, text, lists, links and images. For columns and custom layouts, write the HTML yourself or bring it from a tool like React Email.

**Can different contacts see different content?**
Yes. Type {{ to insert a contact field, with a fallback for when it is empty. Type {% to show a block only to some contacts, pick a version per plan, or repeat a section for each item in a list.

**What does it cost?**
The editor is included for everyone. You pay €0.001 per email you send, with unlimited contacts.

[Home](/index.md) | [Pricing](/pricing)
`,

  'features/smtp': `# SMTP — Plunk

Send from any SMTP client. WordPress, Supabase Auth, Nodemailer or an app you can't change: enter four settings and its email goes out through Plunk.

[Start for free](https://next-app.useplunk.com/auth/signup) | [Set up your domain](https://docs.useplunk.com/verifying-domains)

---

## Settings

- **Host**: \`next-smtp.useplunk.com\`
- **Port**: 465 (TLS) or 587 (STARTTLS)
- **Username**: \`plunk\`
- **Password**: a secret key from your project (\`sk_...\`)

## What you get over SMTP

- **Tracked like the API**: SMTP mail goes out the same way as API mail, so opens, clicks and bounces show up on the contact.
- **A key that can only send**: Give WordPress a key that can send email and nothing else, from the domains you pick.
- **Attachments included**: Invoices and other files go through as they are, up to 10 MB per email.
- **Works with what you already run**: Anything that can send through a mail server can send through Plunk, such as WordPress, Supabase Auth, Nodemailer, Laravel, Django, Ghost, n8n and Rails.

## One bill for every route

SMTP, the API and campaigns use the same domains and contacts, at the same price. Plunk is open source, and 2,500+ products send with it.

## FAQ

**Should I use SMTP or the API?**
Use SMTP when something already sends mail and you do not want to change it. Use the API when you want Plunk templates or want the send to start a workflow.

**Which ports and encryption are supported?**
Port 465 with TLS from the start, and port 587 with STARTTLS. Both are encrypted in transit.

**Can one message go to several people?**
Yes, up to 5 recipients per message, counting To, CC and BCC together.

**What does it cost?**
SMTP is included for everyone. You pay €0.001 per email you send, the same as the API, with unlimited contacts.

[Home](/index.md) | [Pricing](/pricing)
`,

  'features/mcp': `# MCP Server — Plunk

Set up email from Claude or Cursor. Connect any MCP client and your agent creates the project, adds your domain, writes the templates and builds the workflows. Anything that sends to several people waits for your approval.

[Start for free](https://next-app.useplunk.com/auth/signup) | [MCP docs](https://docs.useplunk.com/mcp-server)

---

## Connect

Add \`https://mcp.useplunk.com/mcp\` to any client that supports remote MCP servers (in Claude: Settings → Connectors; in Claude Code: \`claude mcp add --transport http plunk https://mcp.useplunk.com/mcp\`), sign in in your browser and pick the projects it may use. Other clients, Cursor included, run the \`@plunk/mcp\` package with a secret key.

## What your agent can do

- **Sends wait for you**: Campaigns, emails to several people and workflows that send ask you first, with the number of people they reach.
- **It can check delivery**: Ask whether an email arrived and the agent reads its status: delivered, opened or bounced.
- **Read-only when you want it**: Choose Read only when you sign in, and your agent can look at everything but change nothing.
- **Broken workflows stay off**: Steps are checked before they're saved, and a workflow that would fail can't be switched on.
- **One address, nothing to install**: Add the address to your client, sign in in your browser and pick the projects it may use.

## Everything it builds is yours to edit

The projects, templates and workflows your agent makes are ordinary Plunk objects in your dashboard. Plunk is open source, and 2,500+ products send with it.

## FAQ

**Which clients does the Plunk MCP server work with?**
Any app that connects to remote MCP servers, such as Claude and Claude Code, signs in at https://mcp.useplunk.com/mcp. Any other client, Cursor included, runs the @plunk/mcp package with a secret key.

**What can't the agent do?**
Billing, team members and API keys stay in the dashboard, and so does editing a template or campaign that already exists. The agent can create them, send, and read results.

**Can an agent send email without asking me?**
Not to more than one person. Sending a campaign or an email to several recipients asks you through your MCP client first, with the number of people it reaches, and so does turning on a workflow that sends. A single email to one address goes out without a prompt.

**Does it work with a self-hosted Plunk instance?**
Yes. Set MCP_URI on your instance to sign in through your own address, or point the @plunk/mcp package at your API with PLUNK_API_URL.

**What does it cost?**
The MCP server is free for everyone. Emails your agent sends cost the same as any other, €0.001 each.

[Home](/index.md) | [Pricing](/pricing)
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
