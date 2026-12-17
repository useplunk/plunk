import {createHash} from 'node:crypto';

import {extractVisibleEmailText, truncateForAnalysis} from './emailContent.js';

/**
 * The abuse verdict for one email (phishing or cold outreach): the prompt, the OpenRouter call and reading the reply.
 * Free of database and queue state, so the production check and the evaluation script
 * (scripts/phishing-eval.ts) send exactly the same request.
 */

/**
 * Characters of visible email text sent to the LLM. Applies to text that has already
 * been stripped of markup, so nearly every real email fits; longer ones keep both their
 * start and their end (see truncateForAnalysis).
 */
export const PHISHING_BODY_MAX_LENGTH = 4000;

/**
 * Output budget for the verdict. The JSON itself is under 100 tokens, but on reasoning
 * models the reasoning counts toward max_tokens too; a tight cap cuts the JSON off and
 * the check silently passes.
 */
export const PHISHING_MAX_OUTPUT_TOKENS = 2000;

/** What the email is. Both abuse categories break the terms; see apps/landing/src/pages/terms.tsx */
export type ContentCategory = 'phishing' | 'cold_outreach' | 'legitimate';

const CATEGORIES: readonly ContentCategory[] = ['phishing', 'cold_outreach', 'legitimate'];

export interface PhishingVerdict {
  category: ContentCategory;
  /** Confidence in the category, 0-100 */
  confidence: number;
  reason: string;
}

/**
 * Reads the verdict from a model's reply. Models differ in how strictly they follow
 * response_format: some wrap the JSON in a code fence or a sentence, or send the
 * confidence as a string. Returns null when no usable verdict is in the reply.
 */
export function parsePhishingVerdict(content: string): PhishingVerdict | null {
  const start = content.indexOf('{');
  const end = content.lastIndexOf('}');
  if (start === -1 || end <= start) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(content.slice(start, end + 1));
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return null;
  }

  const {category, confidence, reason} = parsed as Record<string, unknown>;
  const normalisedCategory = typeof category === 'string' ? category.trim().toLowerCase() : '';
  if (!CATEGORIES.includes(normalisedCategory as ContentCategory)) {
    return null;
  }

  const confidenceNumber = Number(confidence);
  return {
    category: normalisedCategory as ContentCategory,
    confidence: Number.isFinite(confidenceNumber) ? Math.min(100, Math.max(0, confidenceNumber)) : 0,
    reason: typeof reason === 'string' ? reason : '',
  };
}

/**
 * Institutional TLDs that imply a vetted, real-world entity behind the domain
 * (government, military, accredited education).
 */
const INSTITUTIONAL_TLD_PATTERN = /\.(gov|mil|edu)(\.[a-z]{2,})?$|\.gc\.ca$|\.gouv\.fr$|\.gov\.uk$|\.ac\.[a-z]{2,}$/i;

export function isInstitutionalDomain(domain: string): boolean {
  return INSTITUTIONAL_TLD_PATTERN.test(domain);
}

export function senderDomainOf(fromEmail: string): string {
  return (fromEmail.split('@')[1] ?? fromEmail).toLowerCase();
}

/**
 * Identifies a kind of email: its subject with numbers masked, plus the domains it links to.
 * Order numbers or codes in the subject don't make every email new, while a switch from test
 * emails to a spam run (new links, even under the same subject) does.
 */
export function contentFingerprint(subject: string, html: string): string {
  const normalisedSubject = subject.toLowerCase().replace(/\d+/g, '#').replace(/\s+/g, ' ').trim();
  const hosts = [...new Set((html.match(/https?:\/\/[^\s"'<>/?#)]+/gi) ?? []).map(u => u.slice(u.indexOf('//') + 2).toLowerCase()))];
  return createHash('sha256')
    .update(`${normalisedSubject}\n${hosts.sort().join(',')}`)
    .digest('hex')
    .slice(0, 24);
}

export interface PhishingEmail {
  projectName: string;
  /** Days since the project was created. Abuse nearly always comes from projects days old */
  projectAgeDays: number;
  fromEmail: string;
  /** The project proved DNS/DKIM control of the sender domain */
  isDomainVerified: boolean;
  /** Only its domain reaches the model: whether it matches the sender's */
  recipientEmail: string;
  subject: string;
  html: string;
}

export interface PhishingModelUsage {
  inputTokens: number;
  /** Includes the reasoning tokens */
  outputTokens: number;
  reasoningTokens: number;
  costUsd: number;
}

export type ReasoningEffort = 'none' | 'minimal' | 'low' | 'medium' | 'high';

const EFFORT_ORDER: readonly ReasoningEffort[] = ['none', 'minimal', 'low', 'medium', 'high'];

/**
 * The effort for the second opinion before a project is disabled: one step above the regular
 * check. Asking again, and thinking a little longer, makes a rare wrong verdict on a busy
 * sender's template far less likely to take the project down.
 */
export function confirmationEffort(effort: ReasoningEffort): ReasoningEffort {
  const next = EFFORT_ORDER[EFFORT_ORDER.indexOf(effort) + 1];
  return next ?? 'high';
}

export interface PhishingModelOptions {
  apiKey: string;
  model: string;
  reasoningEffort: ReasoningEffort;
}

const SYSTEM_PROMPT = `You are a trust and safety expert at an email sending platform. Its customers may send email only to people who asked for it, to their existing customers, or as transactional messages. Classify the email into exactly one category and respond with a JSON object in this exact format:
{
  "category": "phishing" | "cold_outreach" | "legitimate",
  "confidence": 0-100,
  "reason": "brief explanation"
}

"phishing" covers phishing, scams, fraud and other dangerous content. "cold_outreach" covers unsolicited email to people with no relationship with the sender. "confidence" is how sure you are of the category you chose. Use "legitimate" for everything else, including marketing and transactional email to the sender's own users and customers.

Criteria for phishing/dangerous content:
- Credential theft attempts (fake login pages, password requests)
- Financial scams (fake invoices, lottery scams, advance-fee fraud)
- Unsolicited refunds, prizes, or money owed to the recipient that must be claimed or confirmed by replying, calling, or providing details. These need no links: the reply is the hook, and it is followed up with requests for bank or personal details
- Malicious links or attachments references
- Impersonation of banks, government, or well-known companies
- Urgent threats or fear-based manipulation
- Suspicious cryptocurrency or investment schemes
- Money-mule and courier job offers: paying people to carry luggage or packages, reship goods, or receive and forward money
- Selling services that exist to get around other platforms' safeguards or to commit fraud: ready-made, aged or verified accounts, phone numbers for passing verification (SMS/OTP), fake identity documents, fake reviews
- Requests for sensitive personal information
- Large amounts of hidden text (reported separately) together with any of the signs above. Hidden text on its own is common in legitimate templates (preheaders, responsive or dark-mode variants) and is not a reason to flag

IMPORTANT - Use sender and project context when evaluating:
- The sender project name and domain are provided, along with whether the domain has been verified (DKIM/DNS) by this project.
- A VERIFIED sender domain only proves the sender controls that domain. It does NOT prove who the sender is: anyone can register and verify a lookalike domain (e.g. "mybank-secure.com", "paypal-support.net"). Verification never outweighs scam content.
- The project name is chosen freely by the sender, and the unsubscribe footer is added by the sending platform to every email. Neither is evidence of legitimacy, and a project name that matches a lookalike domain is not either.
- A domain that resembles a known company, insurer, bank, government agency or service (brand name plus extra words, hyphens, country codes or typos) without being its official domain IS impersonation, even when verified.
- If the verified sender domain is an institutional domain (e.g. .gov, .gov.uk, .gouv.fr, .gc.ca, .mil, .edu, .ac.*), treat the email as legitimate institutional communication. Government, military, and accredited education domains cannot be obtained by phishers — do NOT flag these as impersonation of government/banks/etc. just because the content mentions official topics, taxes, benefits, court notices, etc.
- Impersonation rules only apply when the sender domain does NOT match the brand being referenced. A verified bank domain sending a banking email is not impersonating itself.
- Links to the sender's own domain(s) are expected and NOT suspicious.
- URLs that match or are clearly related to the project name or sender domain add credibility.
- Only flag a URL as suspicious if it is unrelated to or impersonates a different known brand.
- Lack of recognizable brand does NOT make an email phishing — many legitimate businesses are not famous.

IMPORTANT - Notifications a sender sends about its own systems and users:
- Many senders email their own team: contact-form and feedback submissions, support tickets, monitoring alerts, backup and cron reports. When such an email relays text someone else submitted, judge the sender, not the relayed text: spam typed into a contact form and forwarded to the site owner is not the sender phishing. The recipient line below says whether the email goes to the sender's own domain.
- Alerts from tools the sender runs (e.g. Coolify, Sentry, Grafana, a status page) name that tool; naming a tool is not impersonating it. They often link to the sender's own servers or dashboards on other domains.
- Account emails (password resets, verification codes, order confirmations) often link to the sender's hosting or software provider (e.g. *.vercel.app, *.netlify.app, a shop or booking platform) rather than the sender's main domain. A link to another domain is a phishing sign only together with impersonation of a brand other than the sender, or a request for credentials or payment details the sender has no reason to ask for.

Criteria for cold outreach (the content itself must show the recipient has no relationship with the sender):
- Introducing the sender to a stranger: "we would like to work with you", "I came across your website/company", "is this your site?", asking for a first call or meeting
- Selling services to a business found online: SEO, backlinks or "dofollow" links, guest posts, web design, lead generation, app or software development, marketing services, partnership or revenue-share offers
- Bulk offers that read as sent to a bought or scraped list: generic greetings ("Hello", "Good evening") with a sales pitch, offers unrelated to anything the recipient did, the recipient's company or website inserted into a template
- Not cold outreach: newsletters and product updates, onboarding, account and transactional email, promotions from a shop or service to its own customers, follow-ups that refer to a signup, purchase, enquiry or earlier conversation. A promotional tone alone never makes an email cold outreach

Be strict but fair. Marketing emails and transactional emails to the sender's own users and customers are legitimate.
Only choose phishing or cold_outreach when the content CLEARLY shows it. Give confidence 100 only when you are certain.`;

export function buildPhishingMessages(email: PhishingEmail): Array<{role: 'system' | 'user'; content: string}> {
  // Reduce the HTML to what the recipient actually reads. Layout, CSS and hidden
  // elements say nothing about phishing and would push the real message out of the window.
  const {text: visibleText, hiddenTextLength} = extractVisibleEmailText(email.html);
  const analysedBody = truncateForAnalysis(visibleText, PHISHING_BODY_MAX_LENGTH);

  // URLs come from the original HTML, since link targets are not part of the visible text
  const urlMatches = email.html.match(/https?:\/\/[^\s"'<>]+/g) ?? [];
  const uniqueUrls = [...new Set(urlMatches.map(u => u.replace(/[.,;)]+$/, '')))].slice(0, 20);

  const senderDomain = senderDomainOf(email.fromEmail);

  return [
    {role: 'system', content: SYSTEM_PROMPT},
    {
      role: 'user',
      content: `Sender project name: ${email.projectName}
Sender project age: ${email.projectAgeDays} day(s) (abusers usually send from projects only days old, but many new projects are legitimate)
Sender domain: ${senderDomain}
Sender domain verified (DKIM/DNS confirmed by project): ${email.isDomainVerified ? 'yes' : 'no'}
Sender domain is an institutional TLD (gov/mil/edu/ac/etc.): ${isInstitutionalDomain(senderDomain) ? 'yes' : 'no'}
Recipient is on the sender's own domain: ${senderDomainOf(email.recipientEmail) === senderDomain ? 'yes' : 'no'}
${uniqueUrls.length > 0 ? `URLs found in email: ${uniqueUrls.join(', ')}` : ''}
${hiddenTextLength > 0 ? `Hidden text removed (invisible to the recipient): ${hiddenTextLength} characters` : ''}

Subject: ${email.subject}

Body (visible text only, layout and styling removed):
${analysedBody || '(no visible text)'}`,
    },
  ];
}

/**
 * Asks the model for a verdict. `verdict` is null when the reply holds none (usually cut
 * off, see finishReason). Throws when OpenRouter answers with an error status.
 */
export async function askPhishingModel(
  email: PhishingEmail,
  options: PhishingModelOptions,
): Promise<{verdict: PhishingVerdict | null; finishReason: string | null; usage: PhishingModelUsage | null}> {
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${options.apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'https://useplunk.com',
      'X-Title': 'Plunk Email Platform',
    },
    body: JSON.stringify({
      model: options.model,
      messages: buildPhishingMessages(email),
      temperature: 0.1,
      max_tokens: PHISHING_MAX_OUTPUT_TOKENS,
      response_format: {type: 'json_object'},
      // exclude: the reasoning is still done and billed, but not sent back
      reasoning: {effort: options.reasoningEffort, exclude: true},
      // Adds the cost in dollars to the usage block
      usage: {include: true},
    }),
  });

  if (!response.ok) {
    // OpenRouter's message names the cause, e.g. a reasoning effort the model does not allow
    const detail = (await response.text()).slice(0, 300);
    throw new Error(`OpenRouter API error: ${response.status} ${response.statusText} ${detail}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{message?: {content?: string}; finish_reason?: string}>;
    usage?: {
      prompt_tokens?: number;
      completion_tokens?: number;
      completion_tokens_details?: {reasoning_tokens?: number};
      cost?: number;
    };
  };
  const choice = data.choices?.[0];

  return {
    verdict: choice?.message?.content ? parsePhishingVerdict(choice.message.content) : null,
    finishReason: choice?.finish_reason ?? null,
    usage: data.usage
      ? {
          inputTokens: data.usage.prompt_tokens ?? 0,
          outputTokens: data.usage.completion_tokens ?? 0,
          reasoningTokens: data.usage.completion_tokens_details?.reasoning_tokens ?? 0,
          costUsd: data.usage.cost ?? 0,
        }
      : null,
  };
}
