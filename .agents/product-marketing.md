# Product Marketing Context

**Document version:** v4 (draft, for review)
**Last updated:** 2026-12-21

Read by the marketing skills (copywriting, cro, pricing, seo, ...) before they write anything
for Plunk. `PRODUCT.md` covers the product UI; this file covers how Plunk is sold.
`[NEED: ...]` marks a fact we don't have yet. Never fill one in by guessing.
How to apply this to pages (process, copy and layout rules, checks): `.agents/landing-playbook.md`.

## Product Overview
**One-liner:** The open-source email platform: product email, newsletters and automations on one
contact list, in code you can read and run yourself.
**What it does:** Plunk sends transactional email (API and SMTP), campaigns and automated
workflows from one contact list, with segments, an editor, inbound email and an MCP server for
AI agents. It is open source (AGPL-3.0): run it on Plunk Cloud (hosted in Germany) or on your own
servers.
**Product category:** Email platform. Customers search for "Resend alternative", "Mailchimp
alternative", "transactional email API", "open-source email platform", "Loops alternative".
**Product type:** Self-serve SaaS with an open-source, self-hostable core.
**Business model:** Two plans. Free: 1,000 emails a month, Plunk branding. Paid: €0.001 per email
from the first one, no branding, a monthly spend cap. Contacts are unlimited on both, and every
feature is on both. Self-hosting is free.

## Target Audience
**Target companies:** Small, product-led software companies and startups that send email from
their own product. The logo wall is the reference: Krumzi, Waidwissen, Dodo Payments, SnowSEO,
Viral.app, Superblog. Usually founder-led, with a small technical team and no dedicated email or
lifecycle marketer. [NEED: typical team size and monthly email volume of a paying customer]
**Decision-makers:** The technical founder or the first engineers. They pick the tool, wire it up
and often write the marketing emails themselves.
**Primary use case:** Send everything the product needs (signup, receipts, alerts, onboarding,
product updates) from one place, without paying for two tools and keeping two lists in sync.
**Jobs to be done:**
- Get transactional email working quickly and stop thinking about it
- Talk to users after signup (onboarding, updates, win-back) without adding a marketing tool
- Keep the email bill predictable while the user base grows
**Use cases:**
- Signup, password reset and receipts from the API
- An onboarding sequence started by a product event
- A product-update campaign to every user, or to one segment
- Replies and support mail received at the product's own domain

## Personas
| Persona | Cares about | Challenge | Value we promise |
|---------|-------------|-----------|------------------|
| Technical founder (decides and pays) | Cost, focus, not being locked in | Two email tools, two bills, a list that keeps growing | One tool and one bill that grows with what you send, not who you store |
| Engineer (implements) | A clean API, docs, things that don't break | Glue code to sync contacts between tools | One API call sends the email and updates the contact |
| Founder or marketer writing the emails | Easy to write, easy to target | A developer is needed for every copy change | Editor, segments and campaigns in the dashboard |

## Problems & Pain Points
**Core problem:** Product email and marketing email live in different tools. A team ends up with
Resend or SendGrid for transactional email and Mailchimp or Loops for everything else: two
lists, two bills, and code to keep them in sync.
**Why alternatives fall short:**
- Transactional APIs (Resend, Postmark, SendGrid, Mailgun) do campaigns and automation thinly or
  not at all
- Marketing tools (Mailchimp, Kit, MailerLite, Loops) charge by contact count, so the bill grows
  with signups that never pay
- Suites (Customer.io, HubSpot, ActiveCampaign) cost too much and do too much for a small team
- All of them are closed: you can't read the code or leave with the same software
**What it costs them:** Two subscriptions, engineering time on syncing, and a contact-based bill
that grows faster than revenue. [NEED: a real customer's before/after bill]
**Emotional tension:** Fear of a surprise bill. Annoyance at paying for contacts they never email.
Distrust of black-box vendors that can change prices or shut accounts.

## Competitive Landscape
**Direct:** Loops: the strongest all-in-one for SaaS (better than us on that axis alone), but
closed, cloud only and priced by contacts. Win on open source, not on features.
Resend: the developer favourite for transactional email; marketing is a lighter add-on.
**Secondary:** A transactional API plus a newsletter tool (SendGrid/Postmark/Mailgun plus
Mailchimp/Kit/MailerLite): works, but it's two lists, two bills and sync code.
**Indirect:** Raw Amazon SES with home-built templates and lists, or open-source tools (listmonk,
Mautic, useSend) that each cover only part of the job.
Comparison pages exist for all of these under `/vs/*`.

## Differentiation
**Decided (Dries, 2026-12-21): open source leads.** It stays the headline and the H1. No other
open-source email tool is as complete as Plunk. Loops is stronger on all-in-one alone, and
pricing is not a big differentiator.

**Order of the argument:**
1. **Open source (the headline).** AGPL-3.0, on GitHub, the same code on Plunk Cloud or your own
   servers. What it gives the reader: you can read what sends your email, you can leave without
   rewriting anything, and the company can't hide anything from you (public code, public
   pricing, three sub-processors).
2. **Complete (what makes our open source different).** Most open-source email tools do one job:
   listmonk does newsletters, useSend does an email API, Mautic does marketing automation. Plunk does
   transactional email, campaigns and workflows on one contact list. Name the comparison;
   don't write "the only" without it (Mautic covers campaigns and automation).
3. **Fair pricing (supporting, not a headline).** €0.001 per email, unlimited contacts, every
   feature on every plan. One section and a line near the CTA, not a pillar.

**Why customers choose us:** Open code they can trust and leave with, in a product complete
enough to replace two closed tools.

## Objections
| Objection | Response |
|-----------|----------|
| "Is it reliable enough for password resets?" | Sending runs on Amazon SES; delivery is visible per email; status page. [NEED: uptime or volume figure we can publish] |
| "A small/indie company: will it be around?" | Open source: the code stays yours whatever happens, and you can self-host the same software. |
| "€0.001 is suspiciously cheap" | No contact fees and no feature tiers; the price is the same for everyone and published. |
| "Switching means migrating everything" | [NEED: import path for contacts and templates, and how long a typical switch takes] |

**Anti-persona:** Teams that need dedicated IPs, enterprise contracts or a deep marketing suite
(lead scoring, CRM, ads); e-commerce marketers who want a large template gallery and
store integrations; senders of cold or bought lists. [NEED: confirm]

## Switching Dynamics
**Push:** A contact-based bill jumping after a growth spurt. Keeping two tools in sync.
**Pull:** One list and one bill, a published per-email price, open code.
**Habit:** Transactional email that "already works" in Resend or SendGrid; templates built in
the old tool.
**Anxiety:** Deliverability on a new provider, migration effort, a small vendor's longevity.

## Customer Language
**How they describe us (testimonials on the homepage):**
- "Transparent and intuitive UI, extremely easy setup & automation and great support."
- "Lots of care put into Plunk"
- "Clean design, easy to understand, fair pricing."
- "I loved the ease of use, beautiful UI and great UX. Everything simply works."
**How they describe the problem:** [NEED: verbatim lines from reviews, social posts or support
mail, e.g. why they left their previous tool]
**Words to use:** one list, per email, unlimited contacts, open source, your own servers, EU
**Words to avoid:** "solution", "seamless", "powerful", "robust", "unlock", "next-level";
mechanism words on marketing pages where an outcome fits (query, idempotency key, by ID)
**Glossary:** fixed product terms, never renamed: Contact, Event, Action, Trigger, Campaign,
Workflow, Template, Segment, Project, API key (see `PRODUCT.md`).

## Brand Voice
| Attribute | Means | Doesn't mean | Example line |
|-----------|-------|--------------|--------------|
| Direct | Says what it does, in short sentences | Curt or cold | "Call it every time. Email them once." |
| Pointed | Takes a side against how the category works | Mocking competitors | "Storing a million [contacts] you never mail costs nothing." |
| Human | A person built this and talks like one | Cute, emoji, exclamation marks | [NEED: Dries's own writing, e.g. a launch post or tweet] |
| Exact | Real numbers and real limits | Jargon or mechanism detail | "€0.001 per email. Contacts are free, however many you store." |

**Tone by context:**
- Landing: confident and specific, with one or two lines per page that have some bite
- Docs: plain and neutral
- Launch/changelog: what changed for the reader, then how to use it
- Errors and support: calm, what happened and what to do
**Never use:** slogan pairs ("Simple to start. Serious at scale."), "It's not X, it's Y", lists of
"No X, no Y, no Z". They are what makes the site read as generated (audit, 2026-12-21).

## Proof Points
**Metrics:** 5K+ GitHub stars (never the exact count). 2,500+ products send through Plunk every month (sending from their own domain, last 30 days, Dec 2026). Monthly email volume is never published.
**Customers:** Krumzi, Waidwissen, Dodo Payments, SnowSEO, Viral.app, Superblog
**Testimonials:**
> "We wanted a simple, fairly-priced solution, and then we found Plunk." — Malte Prüser, CEO at Krater.ai (on the record; homepage lead quote)
> "Lots of care put into Plunk" — Jonni Lundy, Founding Operations Manager at Resend (never the lead: Resend is the main competitor)
> "Transparent and intuitive UI, extremely easy setup & automation and great support." — Artur Czemiel, Founder at GraphQL Editor
**Value themes:**
| Theme | Proof |
|-------|-------|
| All-in-one | One contact feed with receipts, campaigns, replies and workflows |
| Pricing | 10,000 emails a month: Plunk €10, Resend $20, SendGrid $19.95, Mailchimp $26.50 (published prices, checked 2026-12-21; method in landing-playbook.md) |
| Open source | AGPL-3.0 on GitHub, 5k stars, Docker Compose self-hosting |
| EU and trust | Data stored in Germany, 3 sub-processors, DPA included |

## Goals
**Business goal:** Paid Plunk Cloud usage. Open source earns trust; the hosted product earns the money,
so every page steers to Plunk Cloud. Self-hosting is the exit door that makes the cloud safe to pick,
not the offer.
**Conversion action:** Sign up for Plunk Cloud on the free plan ("Start for free"). GitHub and
self-hosting links stay secondary.
**Current metrics:** [NEED: visitor to signup rate, signup to first email sent]

## Learnings
*Decisions and tested lessons. Newest first. Keep it to about 20 active entries.*
| Date | Learning | Evidence | Applies to | Status |
|------|----------|----------|------------|--------|
| 2026-12-22 | Search: outside the brand name, only Resend-alternative searches rank and click (position 2–4). SendGrid, Mailgun and Customer.io comparisons sit on page two; DKIM/DMARC/SPF tools and the benchmark guides get impressions at position 20–40 and almost no clicks. Push the page-two comparisons before the top-of-funnel guides | Search Console, last 3 months to 2026-12-22: 86% of 5.1k clicks branded; Resend queries 445 clicks at avg 4.3; SendGrid 4.2k impressions at 15.6, Mailgun 3.5k at 15.6 | SEO priorities, /vs, footer links | active |
| 2026-12-22 | No pricing calculator, slider or multi-volume cost table. Cost comparisons stay at 10,000 emails a month, the size of the small projects Plunk wants to win early and keep as they grow | Dries's decision after a buyer-persona review asked for one: at 50k+ transactional-only emails Resend and SendGrid cost less, so a calculator works against Plunk | /pricing, /vs, homepage price chart | active |
| 2026-12-21 | Don't promote the free plan inside pricing content; keep "Start for free" as the CTA | Dries: the free tier costs money | Pricing sections, /pricing | active |
| 2026-12-21 | Competitor prices must be checked on the live pricing page and shown as exact monthly bills; no disclaimers | The old chart overstated Mailchimp ($0.004 vs $0.00265) and used €1 = $1.20 | Every price comparison | active |
| 2026-12-21 | Resend is the main switch source: lead with it wherever competitors appear | Umami: /vs/resend 2,724 views in 90 days, 3x the next; inbox and X | Homepage, /vs, comparisons | active |
| 2026-12-21 | Open source is the reason to trust Plunk Cloud, not a reason to self-host; every CTA goes to the cloud | Dries: the hosted product is how Plunk makes money | All landing copy and CTAs | active |
| 2026-12-21 | Open source is the headline and H1; completeness qualifies it; pricing supports and is not a pillar | Dries's decision: no open-source tool is as complete, Loops beats us on all-in-one, pricing differentiates little | Homepage, all landing copy | active |
| 2026-12-21 | Customers choose Plunk for all-in-one, open source/transparency and per-email pricing | Dries, from reviews and social media | All marketing copy | active |

## Changelog
*Newest first. One line per revision: what changed and why.*
- v4 (2026-12-21) — Proof points updated after the homepage rebuild: 2,500+ products, Malte as lead quote, verified competitor prices; three learnings added; points to landing-playbook.md.
- v3 (2026-12-21) — Goals: Plunk Cloud is the business; open source frames trust, self-hosting is the exit door (Dries).
- v2 (2026-12-21) — Differentiation reordered: open source leads, completeness qualifies it, pricing supports (Dries's decision).
- v1 (2026-12-21) — Initial draft from the landing site, PRODUCT.md and Dries's answer on audience and reasons to choose Plunk.
