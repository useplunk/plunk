import {WIKI_URI} from '../lib/constants';
import {formatDate} from '../lib/date';

/**
 * Everything worth announcing since Plunk Next launched, newest first.
 *
 * One source of truth for both the `/changelog` page and its markdown variant,
 * so the two can never disagree about what shipped. Dates are the day the work
 * landed on `next`, taken from git history.
 *
 * `major` entries carry a miniature of the real product surface; `minor`
 * entries carry a short machine tag instead (an endpoint, a header, an
 * operator). The tag is the at-a-glance version of the feature, so it should be
 * the literal thing a developer would type or see, not a category name.
 *
 * Copy rules, so a new entry reads like the rest:
 * - Title: names the capability in sentence case. No leading "A", no wordplay.
 * - Description: one or two sentences, active voice, present tense. Say what
 *   you can do or what Plunk now does, using the product's own nouns (contact,
 *   campaign, event, workflow step), not synonyms like "recipient".
 * - Numerals for quantities, serial comma, US spelling (except literals such
 *   as the `CANCELLED` status).
 * - Contact-facing pages are "unsubscribe and preference pages"; self-hosting
 *   entries say "self-hosted instances".
 */

export type ChangelogArtifact =
  | 'snooze'
  | 'mcp'
  | 'liquidEditor'
  | 'liquid'
  | 'tableFilter'
  | 'segmentFilter'
  | 'commandPalette'
  | 'onboarding'
  | 'branches'
  | 'inbound'
  | 'inlineImage'
  | 'preview'
  | 'locales'
  | 'security'
  | 'analytics'
  | 'opens'
  | 'delivery'
  | 'twoFactor'
  | 'mcpSignIn'
  | 'apiKeys'
  | 'deliveryIssues';

interface BaseEntry {
  /** ISO date, `YYYY-MM-DD`. */
  date: string;
  title: string;
  description: string;
  /** Where to read more: a feature page or a docs page. */
  href?: string;
}

export type ChangelogEntry =
  | (BaseEntry & {kind: 'major'; artifact: ChangelogArtifact})
  | (BaseEntry & {kind: 'minor'; tag: string});

export const CHANGELOG: ChangelogEntry[] = [
  {
    kind: 'minor',
    date: '2026-12-30',
    title: 'Attachments on received emails',
    description:
      'Plunk now keeps the files people send you, up to 10 MB per email, for 90 days. The email.received event lists each one with an address to download it from. As with sent emails, a received email with attachments counts as 2.',
    href: `${WIKI_URI}/receiving-emails#attachments`,
    tag: 'event.attachments',
  },
  {
    kind: 'minor',
    date: '2026-12-30',
    title: 'Receive emails up to 40 MB',
    description:
      'Emails with large attachments no longer bounce when someone writes to your domain. Self-hosted instances can receive through Amazon S3 to get the same limit, or keep using SNS.',
    href: `${WIKI_URI}/receiving-emails`,
    tag: '40 MB',
  },
  {
    kind: 'minor',
    date: '2026-12-25',
    title: 'Open and click tracking per email',
    description:
      "Turn tracking on or off for a single template, campaign, or API send, whatever your project's setting. Open and click rates only count emails that were tracked.",
    href: `${WIKI_URI}/tracking#overriding-the-project-setting`,
    tag: '"tracking": false',
  },
  {
    kind: 'minor',
    date: '2026-12-25',
    title: 'Set up a project through your AI app',
    description:
      'Connect Claude, ChatGPT, Cursor, or another app during onboarding, choose what you want to send, and paste one prompt. The app adds your sending domain and creates templates, workflows, and campaign drafts for you to review.',
    href: `${WIKI_URI}/mcp-server#sign-in-to-plunk`,
    tag: 'Set up email for my product',
  },
  {
    kind: 'minor',
    date: '2026-12-25',
    title: 'Passkeys and security keys',
    description:
      'Use Touch ID, Windows Hello, your phone, or a YubiKey as the second step after your password. Add several, or keep an authenticator app next to them, and log in with any one.',
    href: `${WIKI_URI}/two-factor-authentication#choose-a-method`,
    tag: 'passkey',
  },
  {
    kind: 'minor',
    date: '2026-12-24',
    title: '10 more languages',
    description:
      'Unsubscribe and preference pages are now available in Danish, Norwegian, Finnish, Romanian, Hungarian, Greek, Ukrainian, Korean, Indonesian, and Vietnamese. Regional locales such as fr-CA now use the closest supported language.',
    href: `${WIKI_URI}/localization#supported-languages`,
    tag: 'locale: fr-CA',
  },
  {
    kind: 'major',
    date: '2026-12-20',
    title: 'Connect AI apps by signing in',
    description:
      'Add one address to Claude, Claude Code, or any app that supports remote MCP servers, and approve it in your browser. You choose which projects it can use and whether it can make changes. The app can create projects and add sending domains for you, and you can disconnect it from your account at any time.',
    href: `${WIKI_URI}/mcp-server#sign-in-to-plunk`,
    artifact: 'mcpSignIn',
  },
  {
    kind: 'minor',
    date: '2026-12-19',
    title: 'Dark mode',
    description:
      'The dashboard, the docs, and this site now come in a dark theme. Pick Light, Dark, or System from the account menu or the command palette.',
    tag: 'Theme: Dark',
  },
  {
    kind: 'major',
    date: '2026-12-11',
    title: "See why emails didn't arrive",
    description:
      "The Security tab groups the last 30 days of bounces and spam reports by cause, such as blocked as spam, failed authentication, or mailbox full. Each cause says what to do, which campaigns or templates sent the emails, and what the receiving server said. Contacts that keep bouncing can be unsubscribed in one step.",
    href: `${WIKI_URI}/list-hygiene#why-emails-didnt-arrive`,
    artifact: 'deliveryIssues',
  },
  {
    kind: 'major',
    date: '2026-12-10',
    title: 'Multiple API keys with permissions',
    description:
      'Give each app its own secret key, with access to only what it needs and only the sending domains you choose. Start from a template like Send emails or Read only, set an expiry, and roll a key without downtime. Plunk shows when each key was last used.',
    href: `${WIKI_URI}/api-keys`,
    artifact: 'apiKeys',
  },
  {
    kind: 'minor',
    date: '2026-12-10',
    title: 'Arabic and Turkish translations',
    description: 'Unsubscribe and preference pages are now available in Arabic and Turkish.',
    href: `${WIKI_URI}/localization#supported-languages`,
    tag: 'ar  tr',
  },
  {
    kind: 'minor',
    date: '2026-12-10',
    title: 'Sign in with Authentik',
    description: 'Self-hosted instances can let people sign in with their Authentik account.',
    href: `${WIKI_URI}/self-hosting/environment-variables`,
    tag: 'AUTHENTIK_OAUTH_URL',
  },
  {
    kind: 'minor',
    date: '2026-12-07',
    title: 'SMTP keeps your headers',
    description:
      'Emails sent over SMTP keep their List-Unsubscribe, List-Id, and Sender headers, and inline images arrive in place instead of as attachments.',
    tag: 'List-Id',
  },
  {
    kind: 'minor',
    date: '2026-12-05',
    title: 'Add DNS records in one go',
    description:
      'Domain setup now walks you through adding the records and waiting for verification. Download them as a zone file and import it at providers like Cloudflare or Route 53.',
    href: `${WIKI_URI}/verifying-domains#import-the-records-in-one-go`,
    tag: 'example.com.zone',
  },
  {
    kind: 'major',
    date: '2026-12-03',
    title: 'Two-factor authentication',
    description:
      'Protect your account with an authenticator app. After your password, Plunk asks for a 6-digit code, and 10 one-time recovery codes get you in if you lose your phone. Plunk emails you whenever two-factor authentication changes on your account.',
    href: `${WIKI_URI}/two-factor-authentication`,
    artifact: 'twoFactor',
  },

  {
    kind: 'minor',
    date: '2026-11-26',
    title: 'Pricing in euros',
    description:
      'New subscriptions are billed in euros, and checkout shows and charges the price in your own currency. Existing subscriptions keep their currency, and can move to euros from the billing tab.',
    href: '/pricing',
    tag: '€0.001 / email',
  },
  {
    kind: 'minor',
    date: '2026-11-12',
    title: 'Lithuanian, Latvian, and Estonian translations',
    description: 'Unsubscribe and preference pages are now available in Lithuanian, Latvian, and Estonian.',
    href: `${WIKI_URI}/localization#supported-languages`,
    tag: 'lt  lv  et',
  },
  {
    kind: 'minor',
    date: '2026-11-07',
    title: 'More detail on bounces and complaints',
    description:
      "Bounce and complaint events include the provider's classification and the receiving server's response. Sends to an address the provider already suppressed are marked as such and no longer count toward your bounce and complaint rates.",
    href: `${WIKI_URI}/list-hygiene#suppressed-addresses`,
    tag: 'suppressedByProvider: true',
  },

  {
    kind: 'major',
    date: '2026-10-24',
    title: 'Schedule and throttle transactional email',
    description:
      'Add delivery to a send to email a contact later, up to 30 days ahead, or at most once per period. Send a usage warning from every request and the contact gets it once a day; throttled sends are never billed. Workflows take the same throttle, so an event tracked on every request starts them at most once per period. Move or cancel a scheduled email from the API, the MCP server, or Activity in the dashboard.',
    href: '/features/scheduling-and-throttling',
    artifact: 'delivery',
  },
  {
    kind: 'major',
    date: '2026-10-24',
    title: 'Open rates that count real readers',
    description:
      'Inboxes like Gmail open some emails automatically, before anyone reads them. Plunk now tells those apart and only counts the open when a contact actually reads your email, so open rates, segments, and workflows reflect real engagement. Expect open rates to look lower, and closer to the truth.',
    href: `${WIKI_URI}/tracking#open-tracking`,
    artifact: 'opens',
  },
  {
    kind: 'minor',
    date: '2026-10-24',
    title: 'Cancelling a workflow stops it for good',
    description:
      'When you cancel a workflow for a contact, they receive none of its remaining emails, even if it was waiting for something they do later.',
    href: `${WIKI_URI}/workflows#executions`,
    tag: 'Cancel execution',
  },
  {
    kind: 'minor',
    date: '2026-10-24',
    title: 'Wait for an event as long as it takes',
    description:
      'A workflow can now wait for an event with no time limit, and continues as soon as the event happens. Leave the timeout at 0 to use it.',
    href: `${WIKI_URI}/workflows#step-types`,
    tag: 'No time limit',
  },
  {
    kind: 'minor',
    date: '2026-10-24',
    title: 'Clearer setup errors for self-hosting',
    description:
      'Self-hosted instances check their Amazon SES setup when they start and name the exact setting to fix, instead of failing on the first email.',
    href: `${WIKI_URI}/self-hosting/environment-variables#aws-ses`,
    tag: 'SES_CONFIGURATION_SET',
  },
  {
    kind: 'minor',
    date: '2026-10-23',
    title: 'Use your own one-click unsubscribe endpoint',
    description:
      "Mark a link in your email with data-plunk-one-click and the inbox's unsubscribe button points at it instead of Plunk's, so headless emails can keep your own preference center.",
    href: `${WIKI_URI}/unsubscribe-pages#using-your-own-one-click-unsubscribe-endpoint`,
    tag: 'data-plunk-one-click',
  },
  {
    kind: 'minor',
    date: '2026-10-21',
    title: 'Several projects in one MCP server',
    description:
      'Give your agent a secret key per project, and every tool takes the project it acts on. Confirmation prompts name the project too.',
    href: `${WIKI_URI}/mcp-server#several-projects`,
    tag: 'PLUNK_API_KEY_ACME',
  },
  {
    kind: 'major',
    date: '2026-10-09',
    title: 'Analytics by stream and period',
    description:
      'Analytics splits into overview, deliverability, engagement, and audience tabs. Filter by period or by transactional email, campaigns, or workflows, and see every rate next to the period before.',
    artifact: 'analytics',
  },
  {
    kind: 'minor',
    date: '2026-10-14',
    title: 'Renewed SMTP certificates load automatically',
    description:
      'The SMTP relay on self-hosted instances picks up renewed TLS certificates within a minute, without restarting the container.',
    href: `${WIKI_URI}/self-hosting/docker`,
    tag: 'fullchain.pem',
  },
  {
    kind: 'minor',
    date: '2026-10-06',
    title: 'Build workflows through the MCP server',
    description:
      'Your agent can create workflows with every step type, connect branches, and check a workflow for errors. It asks you to confirm before enabling one that sends email.',
    href: '/features/mcp',
    tag: 'plunk_check_workflow',
  },

  {
    kind: 'minor',
    date: '2026-09-27',
    title: 'Uploads in a folder of a shared bucket',
    description:
      'Self-hosted instances can store uploads under a folder in the S3 bucket, and Plunk only makes that folder publicly readable.',
    href: `${WIKI_URI}/self-hosting/environment-variables#storage-minio`,
    tag: 'S3_PREFIX=plunk/',
  },
  {
    kind: 'minor',
    date: '2026-09-19',
    title: 'Contacts behind campaign stats',
    description:
      "Click a campaign's bounce, spam report, or unsubscribe count to see the contacts behind it. A contact who unsubscribes twice from the same email counts once.",
    href: `${WIKI_URI}/campaigns#stats`,
    tag: 'Spam reports: 3',
  },
  {
    kind: 'minor',
    date: '2026-09-19',
    title: 'Safe bounce testing with the SES simulator',
    description:
      'Emails to the Amazon SES mailbox simulator trigger events, workflows, and webhooks like any other, but never count toward your bounce and complaint rates.',
    href: `${WIKI_URI}/list-hygiene#testing-bounces-and-complaints-safely`,
    tag: 'bounce@simulator.amazonses.com',
  },
  {
    kind: 'minor',
    date: '2026-09-19',
    title: 'Welsh translations',
    description: 'Unsubscribe and preference pages are now available in Welsh.',
    tag: 'cy',
  },
  {
    kind: 'minor',
    date: '2026-09-05',
    title: 'Delete your account',
    description: 'Delete your account from the account page once you have left or deleted every project.',
    tag: 'Delete account',
  },
  {
    kind: 'minor',
    date: '2026-09-21',
    title: 'Plain text alternative on every email',
    description:
      'Plunk sends a plain text version alongside the HTML of every email, generated from your content. Spam filters score HTML-only messages more harshly, so this lifts deliverability without any change to your code.',
    href: `${WIKI_URI}/list-hygiene#plain-text-alternative`,
    tag: 'text/plain',
  },
  {
    kind: 'major',
    date: '2026-09-11',
    title: 'Snooze instead of unsubscribing',
    description:
      'Contacts can pause your emails for 2 weeks, 1 month, 6 months, or 1 year instead of leaving for good. Plunk resubscribes them automatically when the snooze ends.',
    href: `${WIKI_URI}/contacts`,
    artifact: 'snooze',
  },
  {
    kind: 'minor',
    date: '2026-09-05',
    title: 'Archive campaigns',
    description: 'Hide campaigns and drafts you no longer need from the campaign list. Their stats are kept, and you can restore them.',
    tag: 'archived: true',
  },
  {
    kind: 'minor',
    date: '2026-08-30',
    title: 'Cancelled campaigns return to draft',
    description: 'Cancelling a campaign drops its unsent emails and turns it back into an editable draft.',
    tag: 'CANCELLED → DRAFT',
  },

  {
    kind: 'major',
    date: '2026-08-17',
    title: 'MCP server',
    description:
      'Connect Claude, Cursor, or any MCP client to your project. Your agent can manage contacts, draft campaigns, and send email, and it asks you to confirm before sending a campaign.',
    href: '/features/mcp',
    artifact: 'mcp',
  },
  {
    kind: 'minor',
    date: '2026-08-21',
    title: 'Subscribe and unsubscribe events',
    description: 'Plunk tracks an event whenever a contact subscribes or unsubscribes, so workflows can trigger on it.',
    tag: 'contact.unsubscribed',
  },
  {
    kind: 'minor',
    date: '2026-08-13',
    title: 'API rate limits for self-hosted instances',
    description: 'Turn on rate limits, with burst allowances, for the track, send, and contact endpoints.',
    tag: 'RATE_LIMIT_ENABLED=true',
  },
  {
    kind: 'major',
    date: '2026-08-10',
    title: 'Liquid-aware template editor',
    description:
      'The editor flags Liquid syntax errors as you type, highlights logic tags, and inserts ready-made if, case, and for blocks from a menu.',
    href: `${WIKI_URI}/template-language`,
    artifact: 'liquidEditor',
  },
  {
    kind: 'minor',
    date: '2026-08-09',
    title: 'One-click unsubscribe',
    description: 'Marketing emails include the RFC 8058 headers, so the unsubscribe button built into inboxes works without opening a page.',
    tag: 'List-Unsubscribe-Post',
  },
  {
    kind: 'minor',
    date: '2026-08-04',
    title: 'Insert steps anywhere in a workflow',
    description: 'Add a step between two existing steps, or disconnect and reconnect branches, without rebuilding the workflow.',
    tag: 'Insert Step',
  },
  {
    kind: 'minor',
    date: '2026-08-04',
    title: 'Swedish translations',
    description: 'Unsubscribe and preference pages are now available in Swedish.',
    tag: 'sv',
  },

  {
    kind: 'major',
    date: '2026-07-26',
    title: 'Liquid templating',
    description:
      'Subjects and bodies render with LiquidJS, so templates get conditionals, loops, filters, and fallback values on top of plain variables.',
    href: `${WIKI_URI}/template-language`,
    artifact: 'liquid',
  },
  {
    kind: 'minor',
    date: '2026-07-11',
    title: 'Headers per email type',
    description: 'Marketing, transactional, and headless emails each get only the standard headers their type calls for.',
    tag: 'Precedence: bulk',
  },
  {
    kind: 'minor',
    date: '2026-07-10',
    title: 'Idempotency keys for sends and events',
    description: 'Retry requests safely. A key reused within 24 hours is rejected, so the same email or event is never sent twice.',
    tag: 'Idempotency-Key',
  },
  {
    kind: 'minor',
    date: '2026-07-10',
    title: '90-day email body retention',
    description: 'Plunk deletes rendered email bodies after 90 days. Stats and activity are kept.',
    href: `${WIKI_URI}/data-retention`,
    tag: 'RETENTION_DAYS = 90',
  },

  {
    kind: 'major',
    date: '2026-06-11',
    title: 'Tables with filters and bulk actions',
    description:
      'Contacts, templates, campaigns, and workflows share one table with sorting, faceted filters, and bulk delete.',
    artifact: 'tableFilter',
  },
  {
    kind: 'minor',
    date: '2026-06-21',
    title: 'Japanese translations',
    description: 'Unsubscribe and preference pages are now available in Japanese.',
    tag: 'ja',
  },
  {
    kind: 'minor',
    date: '2026-06-15',
    title: 'Normalized contact emails',
    description: 'Differences in letter case or stray whitespace no longer create duplicate contacts.',
    tag: 'Ana@X.com → ana@x.com',
  },

  {
    kind: 'minor',
    date: '2026-05-25',
    title: 'Preview campaigns as a contact in the segment',
    description: "Preview as now lists contacts from the campaign's segment, so you check the email with data from someone who will receive it.",
    tag: 'Preview as',
  },
  {
    kind: 'minor',
    date: '2026-05-11',
    title: 'Custom MAIL FROM subdomain',
    description: 'Self-hosted instances can choose the subdomain used as the MAIL FROM domain for verified domains.',
    href: `${WIKI_URI}/self-hosting/environment-variables#aws-ses`,
    tag: 'MAIL_FROM_SUBDOMAIN=emails',
  },
  {
    kind: 'minor',
    date: '2026-05-01',
    title: 'Paste contacts into a static segment',
    description: 'Paste a list of email addresses to add the matching contacts to a static segment in one go.',
    tag: 'ana@x.com, ben@y.com',
  },
  {
    kind: 'major',
    date: '2026-05-04',
    title: 'Segments built from segments',
    description:
      'Filter on membership of another segment, or on events a contact has not triggered recently. A win-back audience takes 2 rules.',
    href: '/features/segments',
    artifact: 'segmentFilter',
  },
  {
    kind: 'minor',
    date: '2026-05-10',
    title: 'Variables in webhook steps',
    description: 'Use contact and event data in the URL, headers, and body of a workflow webhook step.',
    tag: 'POST /users/{{ contact.id }}',
  },
  {
    kind: 'minor',
    date: '2026-05-09',
    title: 'Duplicate a workflow',
    description: 'Copy a workflow with all its steps and branches, then edit the copy.',
    tag: 'Onboarding (Copy)',
  },
  {
    kind: 'minor',
    date: '2026-05-09',
    title: 'Change subscriptions from a workflow',
    description: 'The Update contact step can now subscribe or unsubscribe the contact.',
    tag: 'subscribed: false',
  },
  {
    kind: 'minor',
    date: '2026-05-06',
    title: 'Free email tools',
    description: 'Check SPF, DKIM, DMARC, and MX records, inspect email headers, or test an email for spam.',
    href: '/tools',
    tag: 'v=spf1 include:amazonses.com',
  },

  {
    kind: 'major',
    date: '2026-04-24',
    title: 'Command palette',
    description: 'Jump to any page, recent item, or project from anywhere in the dashboard.',
    artifact: 'commandPalette',
  },
  {
    kind: 'major',
    date: '2026-04-19',
    title: 'Guided onboarding',
    description:
      'New projects start with a short checklist based on what you use Plunk for: campaigns, transactional email, or automations.',
    artifact: 'onboarding',
  },
  {
    kind: 'minor',
    date: '2026-04-29',
    title: 'Configurable attachment limits',
    description: 'Self-hosted instances can raise the attachment size and count, up to the 40 MB that SES allows.',
    tag: 'MAX_ATTACHMENT_SIZE_MB',
  },
  {
    kind: 'minor',
    date: '2026-04-27',
    title: 'Remove contact fields with null',
    description: 'Set a field to null to remove it from a contact. Empty strings are ignored, so they never overwrite existing data.',
    href: `${WIKI_URI}/contacts`,
    tag: '"plan": null',
  },
  {
    kind: 'minor',
    date: '2026-04-13',
    title: 'Email IDs on webhook events',
    description: 'Delivery, open, and bounce events include the ID returned by the send request, so you can match each one to its email.',
    tag: 'emailId',
  },
  {
    kind: 'minor',
    date: '2026-04-02',
    title: 'Headless templates',
    description: 'Send your own HTML without the Plunk footer. Unsubscribed contacts are still skipped.',
    href: `${WIKI_URI}/templates`,
    tag: 'type: HEADLESS',
  },

  {
    kind: 'major',
    date: '2026-03-11',
    title: 'Multi-branch conditions',
    description:
      'A condition step can split into as many branches as you need, like a switch statement, with a default branch for everything else.',
    href: '/features/workflows',
    artifact: 'branches',
  },
  {
    kind: 'minor',
    date: '2026-03-24',
    title: 'Chinese translations',
    description: 'Unsubscribe and preference pages are now available in Simplified, Traditional, and Hong Kong Chinese.',
    tag: 'zh-CN  zh-TW  zh-HK',
  },
  {
    kind: 'minor',
    date: '2026-03-18',
    title: 'Italian translations',
    description: 'Unsubscribe and preference pages are now available in Italian.',
    tag: 'it',
  },

  {
    kind: 'major',
    date: '2026-02-17',
    title: 'Inbound email',
    description:
      'Receive email at any address on your domain. Senders are added as contacts, and every message triggers an event and a webhook.',
    href: '/features/inbound-email',
    artifact: 'inbound',
  },
  {
    kind: 'minor',
    date: '2026-02-23',
    title: 'Static segments',
    description: 'Add contacts to a segment by hand. Its members only change when you change them.',
    tag: 'type: STATIC',
  },
  {
    kind: 'minor',
    date: '2026-02-18',
    title: 'Change a workflow trigger',
    description: 'Switch an existing workflow to a different trigger event without rebuilding it.',
    tag: 'trigger: user.upgraded',
  },
  {
    kind: 'minor',
    date: '2026-02-17',
    title: 'Custom recipients in workflows',
    description: 'Send a workflow email to your team or any other address, not only the contact.',
    tag: 'to: team@yourdomain.com',
  },
  {
    kind: 'minor',
    date: '2026-02-19',
    title: 'Spanish, Polish, and Czech translations',
    description: 'Unsubscribe and preference pages are now available in Spanish, Polish, and Czech.',
    tag: 'es  pl  cs',
  },

  {
    kind: 'major',
    date: '2026-01-31',
    title: 'Inline images',
    description: 'Attach an image with a Content-ID and reference it from your HTML. It appears in the email body instead of as an attachment.',
    href: `${WIKI_URI}/api-reference/public-api/sendEmail`,
    artifact: 'inlineImage',
  },
  {
    kind: 'minor',
    date: '2026-01-21',
    title: 'Bounce and complaint filters',
    description: 'Filter the activity feed to bounces and complaints, the events that affect your sending reputation.',
    tag: 'email.bounced',
  },
  {
    kind: 'minor',
    date: '2026-01-12',
    title: 'Older-than segment filter',
    description: 'Match contacts whose date field is more than a set number of days, weeks, or months in the past.',
    tag: 'olderThan 30 days',
  },
  {
    kind: 'minor',
    date: '2026-01-12',
    title: 'Disable signups on self-hosted instances',
    description: 'Block new account signups so only existing users can sign in.',
    tag: 'DISABLE_SIGNUPS=true',
  },
  {
    kind: 'minor',
    date: '2026-01-15',
    title: 'Portuguese and Bulgarian translations',
    description: 'Unsubscribe and preference pages are now available in Portuguese and Bulgarian.',
    tag: 'pt  bg',
  },

  {
    kind: 'major',
    date: '2025-12-29',
    title: 'Email previews in activity',
    description: "Open any sent email from a contact's page or the activity feed to see exactly what they received.",
    artifact: 'preview',
  },
  {
    kind: 'minor',
    date: '2025-12-24',
    title: 'Email verification endpoint',
    description: 'Check an address for valid syntax, disposable domains, plus-addressing, and MX records before you add it.',
    href: `${WIKI_URI}/api-reference/public-api/verifyEmail`,
    tag: 'POST /v1/verify',
  },
  {
    kind: 'major',
    date: '2025-12-21',
    title: 'Translated unsubscribe and preference pages',
    description:
      'Set a language per project, or per contact with a locale field, and these pages follow it. Plunk supports 17 languages today.',
    artifact: 'locales',
  },
  {
    kind: 'minor',
    date: '2025-12-18',
    title: 'Bulk actions on contacts',
    description: 'Select contacts across pages, or every contact at once, then subscribe, unsubscribe, or delete them together.',
    tag: 'Select all 12,480',
  },
  {
    kind: 'major',
    date: '2025-12-11',
    title: 'Security center',
    description:
      "See your project's bounce and complaint rates next to Plunk's thresholds, with a warning well before a rate is high enough to disable the project.",
    artifact: 'security',
  },
  {
    kind: 'minor',
    date: '2025-12-10',
    title: 'Campaigns from templates or past campaigns',
    description: 'Start a campaign from a template, or duplicate a campaign you already sent.',
    tag: 'Duplicate campaign',
  },
  {
    kind: 'minor',
    date: '2025-12-09',
    title: 'HTML code editor',
    description: 'Hand-written HTML templates open in a CodeMirror editor with syntax highlighting and code folding.',
    tag: '<table role="presentation">',
  },
];

/** Entries grouped by calendar month, newest month first, newest entry first. */
export function groupByMonth(entries: ChangelogEntry[]) {
  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date));
  const groups: {key: string; label: string; entries: ChangelogEntry[]}[] = [];

  for (const entry of sorted) {
    const key = entry.date.slice(0, 7);
    let group = groups[groups.length - 1];
    if (!group || group.key !== key) {
      const label = formatDate(`${key}-01`, {month: 'long', year: 'numeric'});
      group = {key, label, entries: []};
      groups.push(group);
    }
    group.entries.push(entry);
  }

  return groups;
}

/** `2026-09-11` → `Sep 11`. */
export function formatDay(date: string) {
  return formatDate(date, {month: 'short', day: 'numeric'});
}
