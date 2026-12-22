# Feature pages audit (step 1)

Done 2026-12-21, read-only. Covers the 9 pages in `apps/landing/src/pages/features/` and their shared components.
Rules come from `.agents/landing-playbook.md`.

**Sources**
- **Umami:** "Plunk Landing", 90 days to 2026-12-21.
- **Claims:** checked against the API, web, MCP and SMTP code and the wiki docs, not against production data. No database queries were run.
- **Rendering:** full-page captures at 1440, 820 and 390 wide, light and dark (54 captures), plus automatic measurements: heading line counts, horizontal overflow and text set at 14px.

**Severity**
- **P0:** false or broken. Fix before anything else.
- **P1:** breaks a playbook rule in a way a reader sees.
- **P2:** weakens the page.
- **P3:** polish.

---

## 1. Traffic ranking

| # | Page | Views | Visitors | Visits starting here | Bounce when starting here | Avg time | Mobile | Google referrals |
|---|---|---|---|---|---|---|---|---|
| 1 | email-editor | 1,085 | 904 | 140 | 76% (118/155) | 26s | 11% | 47 |
| 2 | workflows | 882 | 735 | 131 | 81% (116/143) | 23s | 12% | 26 |
| 3 | smtp | 761 | 659 | 150 | 79% (129/163) | 22s | 16% | 66 |
| 4 | campaigns | 753 | 618 | 113 | 82% (102/124) | 20s | 12% | 37 |
| 5 | transactional-email | 743 | 632 | 93 | 71% (68/96) | 33s | 15% | 32 |
| 6 | mcp | 661 | 578 | 131 | 87% (127/146) | 29s | 13% | 67 |
| 7 | inbound-email | 637 | 542 | 85 | 82% (76/93) | 20s | 11% | 20 |
| 8 | segments | 507 | 421 | 92 | 90% (92/102) | 22s | 6% | 10 |
| 9 | scheduling-and-throttling | 215 | 181 | 44 | 89% (42/47) | 25s | 8% | 7 |

**Reading the numbers**
- **Bounce** is measured only on visits that start on the page, from Umami's Journey report.
  - Umami's per-page "bounces" with a path filter count every visit with one view of that path, which inflates all pages to about 89%. Those figures are not used.
  - For comparison, the whole site's bounce rate is 73%, and the homepage's was 82% before the rebuild.
- **Transactional email and scheduling went live in October**, so they have about two months of data instead of three.
  - Transactional had 344 views in November, the second-best month of any feature page.
  - It also has the lowest bounce rate (71%) and the longest time on page (33s).
- **Where readers come from:** only about 1 visit in 6 starts on a feature page. The rest arrive from another Plunk page, mostly the homepage and the navbar menu.
- **Where visitors go next.** For visits that start on a feature page, the next page is almost always `/pricing` or `/`.
  - email-editor: `/` 10, `/pricing` 8. smtp: `/pricing` 12. transactional: `/pricing` 6, `/features/campaigns` 5.
  - Clicks from one feature page to another are 1–5 per page. Visitors don't browse from feature to feature.
- **Sample size:** numbers starting on one page are small (44–163 visits). Treat them as direction, not as precise rates.

**The pilot is therefore email-editor.** Batches after it: workflows + smtp + campaigns, then transactional-email + mcp + inbound-email, then segments + scheduling-and-throttling.

---

## 2. Faults that repeat across pages (shared components)

Each of these is one fix in a shared file. Fixing it changes all 9 pages, and in some cases the homepage too.

| ID | Sev | Fault | Where | Shared owner |
|---|---|---|---|---|
| S1 | P0 | **Pages scroll sideways at 390px.** The page is 26px wider than the screen on transactional and scheduling, 4px on inbound. Grid items in `ClaimTiles` have no `min-w-0`, so a wide fragment pushes the whole column, text included, past the screen. | transactional, scheduling, inbound | `ClaimTiles` in `snippets/DifferenceSnippets.tsx` (the homepage uses it too) |
| S2 | P1 | **Crushed tiles at 820px.** `ClaimTiles` goes to 3 columns at `md` (768). At 820 each tile is about 230px, so fragments truncate: "Ana Ru…", "Checkout a…", "Getting star…". | all 9 | `ClaimTiles` |
| S3 | P1 | **Reading copy at 14px.** The descriptions in "Also included" are `text-ui`, which breaks DESIGN.md's No-14px-Prose rule. The `MoreFeatures` descriptions have the same problem. | all 9 | `sections/Checklist.tsx`, `features/MoreFeatures.tsx` |
| S4 | P1 | **Comparison tables hide the second column at 390px.** The table has `min-w-[34rem]` inside `overflow-x-auto`. The competitor column sits off-screen with no sign that the table scrolls, so a phone reader sees only the Plunk column. | transactional, campaigns, smtp, scheduling | `ComparisonTable.tsx` |
| S5 | P1 | **Truncated text in the hero pictures**, even at 1440: "Opened the w…", "yourdomain.c…", "Active again, left th…", and `<a class="button">Track` cut mid-tag. A demanding designer would screenshot this first. | editor, workflows, inbound, segments | `SnippetMosaic` and the four hero snippets |
| S6 | P1 | **Every page is the same template:** hero, then "What you get" (3 tiles), "Also included", a comparison table, FAQ, CTA and "More of Plunk". | all 9 | `FeatureHighlights` and the page structure |
| | | - "What you get" is the heading on 3 pages and doesn't say anything. | | |
| | | - None of the homepage's proof appears: no customer logos, no quote, no "2,500+", no GitHub or open source, no price chart. | | |
| | | - Open source, which the positioning puts first, is mentioned on none of the 9 pages. The only exception is one table row on campaigns. | | |
| S7 | P2 | **The H1s follow one formula,** the slogan pairs section 3 of the playbook warns against: "One request in. One email delivered.", "One event in. A sequence out.", "Emails in, actions out.", "One email. Everyone it's for.", "Call it every time. Email them once." | 5 pages | page copy |
| S8 | P2 | **The same CTA paragraph closes 8 pages** (the `FeatureCTA` default body), so the bottom of every page reads the same. | 8 pages | `FeatureCTA` default |
| S9 | P2 | **The Markdown mirror is incomplete.** `content/pages.ts` has no entry for transactional-email, campaigns or scheduling-and-throttling. The 6 pages it does have repeat the false claims below, and the mirror's CTA says "Get started free" instead of "Start for free". | 9 pages | `content/pages.ts` |
| S10 | P2 | **The MCP description runs on every page.** `content/features.ts` describes MCP as "Let your agent run your email", and that line appears in the navbar menu and in the "More of Plunk" block on every page. It is close to the claim section 2 of the playbook forbids ("run your whole account"). | all 9 | `content/features.ts` |
| S11 | P3 | **The FAQ heading sets one word per line** ("Frequently / asked / questions") at every width, because of `max-w-[12ch]`. The homepage shares this, so it was already signed off there. | all 9 | `FAQSection` |
| S12 | P2 | **Claim tiles show the made-up behaviour as proof.** The playbook counts a fragment as proof, so a fragment that draws something false makes the false claim twice. See the per-page sections. | editor, workflows, segments | fragments |

Dark mode held up on every page: soft contrast, no logos vanishing, code blocks fine. The Plunk column band in comparison tables is faint in dark mode (P3).

---

## 3. Per page, in traffic order

Claims are marked **TRUE**, **FALSE** or **UNCLEAR**, with the source. Only FALSE and UNCLEAR items are listed, plus TRUE items worth noting; everything else on the page checked out.

### 1. /features/email-editor

**FALSE claims (P0)**
- **"CSS is inlined and the markup is written for real mail clients, Outlook included."** This is in the tile, the FAQ and the meta description.
  - Nothing in the API or the dashboard inlines CSS. `juice` is only a dependency of the landing app.
  - The visual editor drops every inline style except colour and alignment (`packages/shared/src/email-html.ts`).
- **The "Looks right" fragment** (Gmail, Outlook and Apple Mail, each with a green pill) draws checks that do not exist.
- **"Visual and HTML, both ways: Switch any time without losing your markup."** Switching from HTML to visual opens a warning: "The visual editor may strip or rewrite parts of your HTML" (`EmailEditor.tsx`). The mirror says "your code is never rewritten".
- **"Write once, use everywhere: The same template backs an API call, a workflow step and a campaign. Edit it once."** The same claim is in the FAQ and the mirror.
  - A campaign stores its own subject and body. The `Campaign` model has no template reference.
  - Only API sends and workflow steps reference a template.

**UNCLEAR**
- **"Markup it cannot show visually stays in code mode."** Closer to the truth: you are warned and can choose to stay in HTML.
- **Mode names.** The product labels the modes "Visual" and "HTML"; the page says "Visual" and "Code".

**TRUE**
- Preview as any contact.
- Mobile, tablet and desktop preview widths (375, 768 and 1200px).
- Typing `{{` offers your contact fields.
- `??` fallbacks and Liquid `default` (`template-language.mdx`).
- Nested and custom fields.

**Rules**
- **P1: the H1 and meta, "The editor that speaks both languages",** are an open item in section 9 of the playbook (figure of speech). At 390 the H1 runs to 3 lines and ends on a single word.
- **P1: the page is thin.** It has the hero, 3 tiles, a checklist, the FAQ and the CTA, with no proof beyond fragments.
  - Two of the three fragments are false.
  - It is the most visited feature page, and only 1 in 6 of its visits starts on it.
- **P2: "Built for both halves: Developers write markup, marketers edit copy"** is vague, and the swap test fails: any competitor could write it.
- Plus S2, S3 and S5.

### 2. /features/workflows

**FALSE claims (P0)**
- **"Branches on real data: Split on contact fields, custom data or an earlier open."**
  - A condition step reads only the contact's email and subscription status, its custom data and the event's data (`workflowFields.ts`).
  - It cannot test an open or segment membership.
- **The hero's "Condition: Opened the welcome email?"** draws a condition that cannot exist.
- **The win-back recipe's "Condition: Opened the last email?"**, for the same reason.
- **"Delays on the clock: Wait an hour, a day or until a set date."** A delay takes only minutes, hours or days (`DURATION_UNITS`). It cannot wait until a date.

**UNCLEAR**
- **"Exit when it worked: Stop the sequence once the contact does the thing."** This needs a "wait for event" step plus an exit. There is no automatic goal.
- **FAQ "plus inbound email and contact changes":** the automatic triggers are `contact.subscribed`, `contact.unsubscribed`, segment entry and exit, and `email.received`. `contact.created` is not recorded automatically.

**TRUE**
- Starts from your event.
- Run visibility.
- Webhook step.
- The three re-entry options (`workflows.mdx`).
- A drag-and-drop builder (React Flow).
- The same templates.

**Rules**
- **P2:** the H1 is a slogan pair (S7).
- Plus S2, S3 and S5. At 820 the recipe flows truncate.

### 3. /features/smtp

**FALSE or broken**
- **P0: "SMTP docs" links to `/verifying-domains`.** The docs have no SMTP page: host, port and username appear only in the self-hosting env var reference.
  - This page has the most Google entries after MCP (66) and the most mobile readers (16%). Those readers can't find the settings except in the hero picture.

**TRUE**
- Ports 465 (implicit TLS) and 587 (STARTTLS) (`apps/smtp/src/server.ts`).
- Username `plunk`; password is a key with Emails: write.
- Tracking, because SMTP goes through `/v1/send`.
- Domain-locked keys.
- Multiple recipients, up to 5 per message.

**Rules**
- **P1: "Send via SMTP or API. Your call."**
  - The homepage line that works is "SMTP for tools that only take a mail server, like WordPress or Supabase Auth". This page never names a tool.
  - "Your call" is filler.
- **P2:** the hero picture is one small card in a large empty tile.
- Plus S3 and S4.

### 4. /features/campaigns

**FALSE claims (P0)**
- **"Send a test to your own inbox with real contact data filled in."** Test sends skip variable replacement (`CampaignService.sendTest`: "No variable replacement for test emails").

**UNCLEAR**
- **FAQ "Bounces and complaints unsubscribe the contact automatically."** The bounce path wasn't traced to a subscription change. Bounced contacts are suppressed.
- **Table "Plunk or a separate newsletter tool"** ("Usually per contact", "Synced or imported", "Sometimes") makes generic competitor claims with no `/vs` source (playbook section 5).

**TRUE**
- Audience: everyone, a segment or a custom filter.
- Schedule and cancel.
- Per-campaign unsubscribes, bounces and complaints, with the recipients behind each number.
- Duplicate.
- The campaigns API.
- Test copies go only to project members.

**Rules**
- **P2: the pricing FAQ, "Every email is €0.001 … and the free plan covers 1,000 a month",** reads as an allowance. Playbook section 2: the two plans must not be written as "the first 1,000 free".
- **P2:** "What you get" heading.
- Plus S2, S3, S4 and S7.

### 5. /features/transactional-email

**FALSE claims (P0)**
- **"Safe to retry: … a retried request returns the first result instead of emailing your customer twice."** A reused key is refused with `409 IDEMPOTENCY_KEY_REUSED`, and the original response is not replayed (`idempotency.mdx`, `middleware/idempotency.ts`).

**UNCLEAR, needs a check under playbook section 5**
- **Amazon SES price, "$0.10 per 1,000 emails":** there is no date and no record of a live check.
- **SES "Per-email delivery log: no" and "Basic contact lists":** no source is recorded.

**UNCLEAR**
- **FAQ "Emails sent with a subject and body … are treated as transactional and always delivered."** The email-classification path wasn't traced.

**TRUE**
- Send by template ID with data.
- Webhook events: delivery, open, click, bounce, complaint.
- Scheduling up to 30 days, plus move and cancel from the API and the dashboard.
- Attachments: 10 files and 10 MB by default, inline images supported.
- Keys limited per domain.
- Custom headers.
- Reply-to and sender name.
- Every recipient becomes a contact.

**Rules**
- **P1:** "idempotency key" is on the list of words to avoid in `product-marketing.md`.
- **P1:** S1, the sideways scroll at 390.
- **P2:** the hero picture cuts off "200 OK" and the field values at 390.
- Plus S3 and S4.

### 6. /features/mcp

**TRUE**
- All 49 tool names on the page match the server's tools exactly.
- Sends ask through the MCP client.
- Campaign test copies go only to project members.
- Read-only mode.
- Workflow checks before enabling.

**Rules**
- **P1: playbook section 9 open item.** Bring the page to the homepage angle ("Skip the dashboard", supported claims only).
  - The CTA "Let your agent run your email." is close to the claim section 2 forbids.
- **P2: the 49-chip tool table is mechanism detail.** It fills the second screen, and the page has the second-worst bounce rate of the nine (87%).

### 7. /features/inbound-email

**FALSE claims (P0)**
- **FAQ "Is inbound mail filtered for spam? Yes."** Plunk records spam, virus, SPF, DKIM and DMARC verdicts but does not block on them. You filter in the workflow (`receiving-emails.mdx`).
  - The tile "Checked before it reaches you" implies filtering too.

**UNCLEAR**
- **"Forwarded to your systems … arrive on your webhook in real time"** and the FAQ "What does Plunk send to my webhook?". There is no inbound webhook as such. Forwarding is a webhook step in a workflow you build.

**MISSING (P1)**
- **Pointing the MX at Plunk replaces an existing mailbox on that domain,** for example Google Workspace. The docs recommend a subdomain.
  - This is the reader's first worry, and the page says "One MX record covers the whole domain" without the caveat.

**TRUE**
- One MX record covers every address.
- Senders become contacts.
- Starts workflows.
- Sanitized HTML.
- Auto-reply through a workflow.
- An "update contact" step exists.

**Rules**
- **P2:** the H1 is a slogan pair.
- **P1:** S1, the sideways scroll at 390.

### 8. /features/segments

**FALSE claims (P0)**
- **"Workflow branches: The same segment can split a workflow"** and the FAQ "Segments can gate a workflow branch". Workflow conditions cannot read segment membership. Segment entry and exit can start a workflow, which is true and already on the page.

**UNCLEAR**
- **"Fewer unsubscribes, a better sending reputation":** plausible, but there is no proof.

**TRUE**
- Static lists.
- Filters on opens, clicks and events.
- AND/OR groups.
- Custom fields.
- Entry and exit events, when membership tracking is on.

**Rules**
- **P1: "A query, not a copy."** This is the "It's not X, it's Y" pattern.
- **P1: the hero subtitle ("A segment is a query, re-run every time you use it") is mechanism.**
- The page has the worst bounce rate of the nine (90%).

### 9. /features/scheduling-and-throttling

**FALSE or stale (P0)**
- **Out-of-date example dates.** The code sample and the "A reminder in three days" row both use `at: '2026-11-01T09:00:00Z'`, which is in the past. Pasted today, the email goes out immediately.
  - The fragment's "Mon 1 Nov" is a Sunday in 2026.

**UNCLEAR, playbook section 5**
- **The "Typical email API" column** (can schedule, can move or cancel) has no named provider and no source.

**TRUE**
- `delivery.throttle` with window, key and scope.
- `throttle: {}` means once ever.
- `nextAllowedAt` in the response.
- Throttled sends are never billed and leave the contact untouched.
- Safe when sends run at the same time.
- Workflow-entry throttle.
- The MCP server can schedule, move and cancel.

**Rules**
- **P1: "No cache of who was told what, and no cron job"** (subtitle and meta) is a "No X, no Y" list.
- **P1:** S1, the sideways scroll at 390.
- **P2:** the CTA H2 runs to 3 lines at 390 and ends on a single word.

---

## 4. Not checked, or left out

- **Competitor facts were not re-checked live.** None of the feature pages has a dated, live-checked competitor fact. That check is for when a page keeps a comparison (playbook section 5).
- **The support inbox and X were not read in step 1.** They come in at the brief, for objections such as inbound and an existing mailbox.
- **The impeccable detector, tsc and lint were not run,** because nothing was changed.

## Rules from the email-editor pilot (Dries, 2026-12-21)

These apply to the other 8 pages; they go into the playbook in step 5.

1. Lead with what the reader comes to check (does it do X, can I bring my own, who can use it, what does the recipient see), not with the product's cleverest internals. Internals go inside pictures or one FAQ answer. Reason: the first proposals headlined field coverage and logic blocks; Dries asked whether that is what people want to read.
2. Pictures show what the reader gets, never a warning, error, confirm dialog or limit. Reason: the "Switch to the visual editor? / Switch anyway" dialog was "super weird" on a landing page.
3. Show the result itself, large, with minimal chrome: one object and at most one chip of context. Reason: the preview tile with two control rows around a small cropped email was "weird"; one phone-width email with a "Preview as" chip was "exactly what I am looking for".
4. Don't cut the strongest capabilities to keep a page short. After the first three tiles, give them a second row of wider tiles (`span: 'half'` or `'full'`), each with one sentence and one picture, not a checklist. Reason: the first batch-1 build dropped "see who unsubscribed and who marked it as spam" from campaigns; Dries: "we should not cut out some of our most powerful capabilities".
5. The hero picture is as composed as the bento below it: full width under the copy, on the same tile surface. It shows the result (the email the recipient gets, the sequence on the builder's canvas, the settings and the delivered mail), with a crop or a second object at its edge. It gets its own phone design, not a squeeze. Reason: Dries found the single small cards in the side column "weak and quite boring compared with the polished bentos"; the full-width stages were approved as "the standard for the other pages" (2026-12-21).
6. No captions that state what the picture already shows. Before keeping a chip, label or caption, ask whether a reader would get the picture without it; if yes, cut it. Keep a label only when it adds a fact (a count, a date, a recipient, a type) or is itself the feature (the "Preview as" chip). Reason: Dries on the MCP hero's "The template it wrote" chip: "Of course it is the template it wrote." The sweep cut eleven captions across MCP, editor, workflows, inbound, segments, scheduling and campaigns (2026-12-21).
7. Landing copy stays short: a tile is a title and one short line. Thresholds, limits and edge cases go in the FAQ or the docs, and the picture can carry a number when it's the point. Reason: Dries on the /eu, /aws-ses and /open-source tile drafts: "this is a landing page and your copy should not be too detailed" (2026-12-21).
8. Don't name our vendors or sub-processors on marketing pages. Say what the reader gets (data stays in Germany, a DPA covers it) and leave the names to /dpa. Amazon SES is the exception, because the product is openly built on it. Reason: Dries on the /eu sub-processors tile: "Why are you putting our vendors on a landing page?" (2026-12-21).
9. Judge each page on its own; don't roll one format out everywhere. The feature-page hero stage and bento fit feature pages. Pricing, tools, comparisons and guides each have their own job. "Already solid, skip" is a valid result, and the default fix is the smallest one that removes the real problem (a false claim, a bug, a missing answer). Reason: Dries on the /pricing rebuild, which put the plan cards in a box inside the hero's box: "you have made the pricing page worse by trying to fit it into a format that doesn't work for it" (2026-12-21). The original layout was restored, with only the false self-host line fixed and a billing FAQ added.

Batch 1 (workflows, smtp, campaigns) and the email-editor were approved as the reference for design and copy on the remaining pages.
