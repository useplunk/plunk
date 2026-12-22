# Landing playbook

How to write, design and check a page on the landing site (`apps/landing`). It was distilled from the
homepage rebuild in December 2026, which Dries signed off as "exactly as I would want it to be".
Apply it to every other page: features, pricing, vs, guides, tools.

**Read with:**
- `.agents/product-marketing.md`: positioning, audience, proof points.
- `apps/landing/DESIGN.md`: tokens, type ramp, components.
- `PRODUCT.md`: the product UI.

This file holds what those three don't: the process, the rules learned from rejected drafts, and
the checks that catch them.

**The reference implementation is the homepage:**
- `apps/landing/src/pages/index.tsx`, with its components in `src/components/home/`:
  `HomeBento`, `AgentSetup`, `QuoteWall`, `PriceComparison`, `BrandMarks`.
- When in doubt, open the homepage next to the page you are working on and make them feel like one site.

---

## 1. Process

The first homepage rewrite was rejected as worse than the original ("Holy shit, this is terrible").
It went wrong because the copy was written before any evidence was gathered. The order that worked:

1. **Evidence first, read-only.** Collect what real people say and do before writing a line. Sources, in order of value:
   - **Umami** (analytics.driaug.com, website "Plunk Landing"):
     - entry pages, bounce rate, time on page, device split;
     - the Journey report, which shows where visitors click next.
     - It decides what deserves space. The 4 comparison rows were chosen this way.
   - **Support inbox** through the Shipmail connector, read-only: why people switch, what they compare against, objections. Never send, reply or modify.
   - **X posts** about Plunk: customer language ("cheaper", "simple", "pay for what you send", "switched").
   - **Production database:** only for a number Dries agrees to publish, read-only.
     - Example: products sending from their own domain in the last 30 days, the source of "2,500+".
     - Ask before every query.
   - **The page's own sources of truth:**
     - the `/vs/*` page for any competitor claim;
     - the pricing config for any price;
     - the MCP tool list for any MCP claim.
   - **Competitors' live pages**, in Chrome, for prices and logos. See section 5.
2. **Write a short brief.** The reader, the order of the claims, which proof sits next to each claim, and the words to use and avoid. Get Dries's OK.
3. **Propose copy in chat before code.** For anything new or contested, write 2 or 3 approaches and recommend one.
   - On the homepage these were: evidence-led (Ramp, PostHog), engineer-led (Loops), plain (Linear).
   - Point edits don't need this.
4. **Build.**
   - Graphics through the stageshow skill.
   - Layout and the audit through the impeccable skill.
5. **Self-critique, fix, and only then hand over.** Section 8 has the checklist.
   - If you can still name a fault, the page is not ready for review.
   - Dries asked, "why did you ask me to review when you knew it wasn't meeting my standard yet".

## 2. Facts and positioning (the source of truth for copy)

**Positioning**
- **Headline:** "open-source" stays in the H1 ("The open-source email platform"). It is how people find Plunk: open-source lists, OpenAlternative, the GitHub post.
- **What makes them stay:** price and completeness. Each needs proof on the page.
- **Push the hosted product.** Plunk Cloud is the business.
  - Every primary CTA is "Start for free" to cloud signup.
  - GitHub and self-hosting are secondary links: the exit door that makes the cloud safe to pick.
- **Audience:** companies like the logo wall (Krumzi, Waidwissen, Dodo Payments, SnowSEO, Viral.app, Superblog). A founder or developer on a laptop, often leaving Resend, who found Plunk through open source.
  - 93% of homepage visits are on desktop.
- **Resend is the main switch source.** Lead with it wherever competitors appear.

**Numbers we publish, exactly as written**

| Fact | Write it as | Notes |
|---|---|---|
| GitHub stars | **5K+** | Never the exact count. Dries bumps it himself (6K next). |
| Usage | **2,500+ products** | "send with Plunk" fits a heading. "every month" goes in body copy if needed. |
| Price | **€0.001 per email** | Paid plan bills every email from the first one. |
| Contacts | **unlimited / free, however many you store** | True on every plan. |
| Speed | **first email in 5 minutes** | Dries confirmed it. |
| Hosting | **EU (Germany)** | |
| Licence | **AGPL-3.0** | |

**Never publish**
- **Monthly email volume.** It is low and would scare buyers.
- **"The first 1,000 emails are free".** These are two separate plans: the free plan is 1,000 a month with branding; the paid plan bills from email one. Writing it as an allowance is false.
- **"Free forever"**, or any wording that promises the free plan lasts. The terms only promise "a limited number of emails per month, as shown on our pricing page". Use "No credit card needed to start" (Dries, 2026-12-22).
- **Promotion of the free plan inside pricing content.** The free tier costs money.
  - Keep the "Start for free" button.
  - Don't add lines like "Or stay on the free plan: 1,000 emails a month".
- **The SDK (`plunk.emails.send`)** in code samples. It is deprecated; use the REST API or SMTP.
- **"Run your whole account from the MCP".** It is not true.
  - Billing, API keys, team members, editing templates or campaigns, and deleting segments are not possible from the MCP.
  - The supportable claim is "from sign-in to your first email without opening the dashboard".
  - Anything that sends waits for approval.

## 3. Copy rules

**Voice: short and dry, one claim per line.** Keep the same quality all the way down the page; the bottom half is where it used to slip.

- **Say what it does, plainly.**
  - Dries called "SMTP for apps that already speak it" cringy. It became "SMTP for tools that only take a mail server, like WordPress or Supabase Auth".
  - Name real tools instead of a figure of speech.
- **Explain what, not how.** The original complaint was "too many details about inner workings". Cut mechanism (queues, workers, DNS internals) unless the page is docs.
- **Headings are short and must fit.**
  - Aim for 1 line on desktop and at most 2 on a 390px phone.
  - The `SectionHeader` title is capped at 20ch, so about 22 characters fit per line on desktop.
  - Measure, don't guess (see section 8).
  - Rejected: "2,500+ products send through Plunk every month." (3 lines). Became "2,500+ products send with Plunk."
- **A heading covers everything under it.**
  - "Marketing email, built in." was rejected because the bento also covers history, inbound, validation and reputation.
  - It became "More than an email API."
  - Check the heading against every tile or row below it.
- **Humour comes from the reader's situation, never from wordplay about the product.**
  - At most one dry line per screen, and it sits beside proof, never instead of it.
  - Good: "No tiers to outgrow. So you'll never get the upgrade email."
- **Proof next to every claim:** a number, a named customer, a quote, or a picture of the product doing it.
- **Customer words:** simple, cheaper, pay for what you send, switched.
- **Avoid:**
  - platform-speak;
  - "all-in-one" as a bare label;
  - seamless, powerful, robust, unlock;
  - slogan pairs ("Simple to start. Serious at scale.");
  - "It's not X, it's Y";
  - "No X, no Y, no Z" lists;
  - eyebrows above headings;
  - exclamation marks.
- **Don't write the category's default sentence.**
  - A draft line, "Onboarding that runs itself", was a near-copy of a Loops heading.
  - Run the swap test: if a competitor could put the line on their site unchanged, rewrite it.
- **Run the humanizer skill** on English copy before handing over.
- **Benchmarks name their source and its data date.**
  - Guides once carried figures like "371% better" and industry tables with no origin. They now cite Mailchimp's published benchmarks (data as of December 2023), with the date read in a comment.
  - An uplift or market statistic without a source is advice dressed as data: say the advice, drop the number.

## 4. Layout and visual rules

**Surfaces**
- **No box in box.** A white card inside a grey tile was rejected as "very poor".
  - One surface per section.
  - Draw charts and content directly on it.
- **Stand out through layout, not loud colour.**
  - A full dark panel for pricing "draws all the attention to it when someone is quickly scrolling".
  - The grey tile (`bg-tile` + `rounded-card`) is the section surface.
  - A section earns attention with one big number or picture, not with a heavier fill.
- **Ink (black) is used once on the homepage:** the campaigns tile in the bento.
  - Don't add more ink blocks.
  - In dark mode, ink becomes one step lighter than the page (`INK` in `HomeBento.tsx`).

**Balance and alignment**
- **Pages should feel balanced and polished.**
  - Two columns on one 12-column grid, aligned to the same start lines.
  - Matching bottom edges, using `items-end` when one column is taller.
  - No void under a short column.
  - No single word alone on a heading's last line.
- **Testimonials:**
  - One centred lead quote (Malte, Krater.ai), with the key sentence highlighted.
  - Then an even grid.
  - Don't feature people from competitors. Jonni (Resend) stays in the grid, not the lead.
- **Comparison rows:**
  - A ruled list: small grey logo and name, a one-line reason to switch, then "Compare".
  - Logos stay small and grey, so competitor brands never become the loudest thing on the page.

**Theme and responsiveness**
- **Dark mode is soft contrast.**
  - A charcoal ground and softened ink.
  - Never near-white on near-black.
  - Check every section in dark mode.
- **Mobile:** layouts that sit side by side on desktop must stack on phones.
  - Example: the price chart puts each name above its own bar at 390px, because the bars collapsed when the two shared a row.
- **Tables fit the phone; they don't scroll sideways.**
  - At 390px a sideways-scrolling table hides its last column, which on /vs is the competitor, the reason for the page.
  - `ComparisonTable` drops its minimum width below `sm`; `GuideTable` stacks each row into a labelled block from three columns.
- **Judge each page on its own.** A format that suits one page type (the feature-page hero stage) does not suit every page. "Already solid, skip" is a valid outcome; see rule 9 in `feature-pages-audit.md`.
- **Inherit text colour.** Images that don't follow the text colour (the Plunk logo is an `<img>`) need an explicit `invert` or `dark:invert` for their surface.

**Respect DESIGN.md**
- Black, neutral and white only; colour only for state.
- No gradient text.
- No reading copy at 14px.
- JetBrains Mono only for data.

## 5. Competitor content

**Which competitors**
- Pick the ones people visit, measured in Umami. The homepage uses 4 (Resend, SendGrid, Customer.io, useSend), most visited first.
- /vs page views over the 90 days to 2026-12-21:

  | Page | Views |
  |---|---|
  | Resend | 2,724 |
  | SendGrid | 866 |
  | Customer.io | 780 |
  | vs index | 549 |
  | useSend | 447 |
  | Mailchimp | 341 |
  | Mailgun | 305 |
  | Brevo | 283 |
  | ConvertKit | 211 |
  | Amazon SES | 156 |
  | Loops | 130 |

**Every claim about a competitor comes from its `/vs` page.** Check that page before changing a line. A code comment says so.

**Logos**
- Use the mark the brand's live site uses today, not an old repo file.
  - useSend was first drawn from an outdated logo in its repo; the live mark is a pixel chevron from `usesend.com/logo-squircle.png`.
- Draw them in `currentColor`, without the brand's colours or the tile behind them.
- Size them optically next to each other.
- Record the source in `BrandMarks.tsx`.
- Don't give up early. Dries pushed back on "couldn't find logos", and all four were found:
  - Simple Icons;
  - the brand's favicon or site logo;
  - its GitHub repo.

**Price comparisons: accurate numbers, no disclaimers**
- Dries removed the source note under the chart. The fix for doubt is checking the numbers, not footnoting them.
- **Method:**
  - Each provider's cheapest plan that covers the compared volume (10,000 emails a month).
  - At its published monthly price, from the provider's own US pricing page, read in Chrome.
  - Sliders and contact tiers only show their numbers in a browser.
- **Show monthly bills, not per-email prices.**
  - $26.50 and $19.95 are exact.
  - $0.00265 can't be shown to 3 decimals honestly.
- **Contact-priced tools** (Mailchimp): find the smallest tier whose send limit reaches the volume.
  - Mailchimp Essentials allows 10× contacts in sends.
  - So 10,000 emails needs the 501–1,500 tier at $26.50; the 500 tier stops at 5,000.
- **Currency:** convert EUR at the ECB reference rate (eurofxref-daily.xml), with the date in a code comment. `USD_PER_EUR` lives in `PriceComparison.tsx`.
- **Record the plan, price and date checked** in a comment next to the data.
- **Re-check the prices and the rate every few months.**
- **What the December 2026 check found:**
  - The old chart said Mailchimp cost $0.004 per email; it is $0.00265.
  - It used €1 = $1.20; the rate was $1.0707.
  - Both were wrong for months.

**Values on 2026-12-21, at 10,000 emails a month**

| Provider | Plan | Monthly price | Compared with Plunk |
|---|---|---|---|
| Plunk | €0.001 per email | €10 | |
| Resend | Pro, 50,000 emails | $20 | 1.9× |
| SendGrid | Essentials 50k | $19.95 | 1.9× |
| Mailchimp | Essentials, 501–1,500 contacts | $26.50 | 2.5× |

## 6. Testimonials and people

- **Malte Prüser, CEO at Krater.ai** gave his quote on the record (May 2026).
  - His photo is from x.com/maltepruser, saved as `public/assets/malte.jpg`.
  - Confirm with him that the photo can be used before publishing.
- **Order of the rest:** Artur, Joe, Alisson, Noah, Jonni, Pierre.
- **Quotes that name a result beat quotes that say "easy".** If new quotes are gathered, ask for the outcome.

## 7. Reference sites, and what to take from them

| Site | What to take |
|---|---|
| Ramp, Cal.com | Every claim has evidence beside it: customer counts, named outcomes, quotes with names. |
| PostHog | Real numbers with a dry caption; jokes sit next to the proof. |
| Loops | Show the product, and talk to the engineer who must approve it. Closest category; never copy its lines. |
| Resend | Almost all of its persuasion is named quotes. It says nothing about price, workflows or open source, which leaves that ground to Plunk. |
| Linear, Notion | Very few words: one claim plus 1–2 sentences, about 20–35 words, per section. |

**Homepage Umami baseline, before the rebuild:**
- 82% bounce rate;
- about 45 seconds per visit;
- 24,451 views over 90 days.

Of 6,683 onward clicks from `/`:
- /pricing: 3,833;
- /made-by-humans: 725;
- /vs pages: about 770 combined.

Compare against these figures after launch.

## 8. Before handing over

**Run, from `apps/landing`:**
- `npx tsc --noEmit`
- `pnpm lint`: 1 known warning, `<img>` in the logo wall.
- The impeccable detector on every changed file. It must return `[]`:
  `<impeccable skill dir>/scripts/impeccable detect --json <files>`

**Look:**
- **Screenshots** of every changed section:
  - at 1440, 820 and 390 wide;
  - in light and dark;
  - as rendered, not as a typecheck.
- **Heading lines.** Count every h1 and h2 at the three widths, as rendered height divided by line height. Anything over 2 lines on a phone gets shortened.

**Self-critique.** What would a demanding designer screenshot and send back?
- the same number shown twice;
- a missing or stale fact;
- columns that don't line up;
- small grey text below readable contrast;
- a box inside a box;
- one section much louder than its neighbours;
- a logo that vanishes in one theme;
- a heading that doesn't cover its content;
- a line that sounds clever instead of clear.

Fix all of it before handing over, and list anything you could not fix.

**Keep the copies in sync**
- **Markdown mirror:** each page's content is duplicated in `apps/landing/src/content/pages.ts` for AI and Markdown readers. Update it in the same change.

**Report and commit**
- Give the localhost route (`http://localhost:4000/...`) and say what you looked at.
- Commit only when Dries asks.

## 9. Open items on other pages

Status after the whole-site pass of 2026-12-21. The earlier items (email-editor H1, the MCP angle, the deliverability table at 390px, competitor prices) are done.

**Decisions for Dries**
- Settled 2026-12-22: the free plan is never "free forever" and never "the first 1,000 free". The homepage hero line and CTA, the default `FeatureCTA` body, the /pricing plan label and their Markdown copies now say "No credit card needed to start" and describe the free plan as its own plan.
- **/made-by-humans** (3.6k views in 90 days) ends without a next step. It is Dries' own voice, so nothing was added.

**Facts not verified, so not published**
- Brevo's free-plan daily limit: its pricing page renders client-side and does not show it.
- Whether Kit, Buttondown and Klaviyo send transactional email: not stated on their own pages. Those table rows were removed.
- Klaviyo's price at 10,000 profiles: the slider does not render outside a browser. The old "around $150" claim was removed.

**Re-check due**
- Competitor columns on /vs carry `checked on <page>, 2026-12-21` comments. Re-check them every six months, and whenever a competitor changes its pricing page.
