import {convert} from 'html-to-text';

/**
 * Derive the `text/plain` alternative for an HTML email body.
 *
 * Every message we send is a `multipart/alternative`, so a missing text part is not
 * merely a lost fallback — it is a container that advertises alternatives and then
 * offers none. Spam filters read that as evasion: SpamAssassin scores `MIME_HTML_ONLY`
 * (+2.0) and `MPART_ALT_DIFF` (+0.7) on it, which is enough to push an otherwise clean
 * message most of the way to a spam verdict.
 *
 * The conversion has to stay *faithful* to the HTML to be worth doing. A stripped-tags
 * blob that drops link targets scores worse than no text part at all, because a text
 * part whose content diverges from the HTML is exactly the shape of a filter-evasion
 * message. Hence `html-to-text` rather than a regex: it renders links as `text [url]`,
 * keeps list and table structure, and falls back to image alt text.
 */
export function htmlToPlainText(html: string): string {
  return convert(html, {
    // Long lines are handled by the quoted-printable encoder at send time, which can
    // break anywhere without changing how the text renders. Wrapping here instead
    // would bake hard newlines into the content and re-flow the recipient's message.
    wordwrap: false,
    selectors: [
      // Tracking pixels and spacer images carry no meaning, and their alt text (when
      // they have any) is noise in a reading order.
      {selector: 'img', format: 'skip'},
      // Plunk's editor emits table-based layout, not tabular data. Rendering those as
      // ASCII tables would turn a normal email into a wall of pipes and dashes.
      {selector: 'table', format: 'block'},
      {selector: 'td', format: 'block'},
      {selector: 'tr', format: 'block'},
      // `text [url]` beats a bare URL: it keeps the anchor text that tells the reader
      // where the link goes, which is what keeps the two parts semantically equal.
      {selector: 'a', options: {hideLinkHrefIfSameAsText: true}},
      // html-to-text upper-cases headings by default. Left on, a normal email subject
      // line becomes SHOUTING in the text part and feeds spam filters' caps-ratio
      // heuristics.
      {selector: 'h1', options: {uppercase: false}},
      {selector: 'h2', options: {uppercase: false}},
      {selector: 'h3', options: {uppercase: false}},
      {selector: 'h4', options: {uppercase: false}},
      {selector: 'h5', options: {uppercase: false}},
      {selector: 'h6', options: {uppercase: false}},
    ],
  });
}

/**
 * Encode a string as quoted-printable (RFC 2045 §6.7).
 *
 * Needed because our parts declare `charset=utf-8`, and UTF-8 is not 7-bit safe: a
 * single emoji or accented character makes a `Content-Transfer-Encoding: 7bit` header
 * a lie about the bytes on the wire. Quoted-printable is the right fix rather than
 * base64, which would trip SpamAssassin's `MIME_BASE64_TEXT` and trade one rule hit
 * for another.
 *
 * It also solves line length. RFC 5322 §2.1.1 caps a line at 998 characters, and
 * quoted-printable's soft line break (`=` at end of line) lets us satisfy that
 * invisibly — the break vanishes when the client decodes it, so unlike a hard wrap it
 * cannot re-flow the recipient's text or split a long URL.
 */
export function encodeQuotedPrintable(input: string): string {
  // Normalize every line ending to a lone LF first, so the joins below are the only
  // place line endings are produced and a CRLF in the input cannot become CRCRLF.
  //
  // LF rather than the CRLF the RFC asks for, to match the rest of the raw message
  // (see `sendRawEmail`), which has always used bare LF and which SES normalizes on
  // the way out. Emitting CRLF only inside part bodies would risk a normalizer that
  // rewrites every LF turning our CRLF into CRCRLF.
  return input
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map(line => wrapQuotedPrintableLine(encodeLineTokens(line)))
    .join('\n');
}

const utf8 = new TextEncoder();

/**
 * A byte as two upper-case hex digits, the form both `=XX` (quoted-printable, RFC 2047)
 * and `%XX` (RFC 2231) escapes use.
 */
function hexByte(byte: number): string {
  return byte.toString(16).toUpperCase().padStart(2, '0');
}

/**
 * Encode one line into atomic tokens, each either a literal character or an `=XX` group.
 *
 * Tokenizing matters because an `=XX` escape cannot be split across a line break — the
 * decoder would read the fragments as literal text, which is how mojibake gets into an
 * otherwise correct message. Emitting whole tokens makes that unrepresentable rather
 * than something the wrapper has to remember to check for.
 */
function encodeLineTokens(line: string): string[] {
  // Byte-wise, not character-wise: a multi-byte UTF-8 character must become one `=XX`
  // group per byte. Iterating JS characters would emit code points instead and produce
  // something no decoder can read back.
  const bytes = utf8.encode(line);

  return Array.from(bytes, byte => {
    // `=` starts an escape, so it must itself be escaped.
    if (byte === 61) {
      return '=3D';
    }
    // Tab and space are legal literals except at end of line, handled by the wrapper.
    if (byte === 9 || byte === 32 || (byte >= 33 && byte <= 126)) {
      return String.fromCharCode(byte);
    }
    return `=${hexByte(byte)}`;
  });
}

/**
 * Soft-wrap an encoded line to the 76-character limit quoted-printable imposes
 * (RFC 2045 §6.7).
 *
 * The budget is 73 rather than 75 because the last token on a line may still grow: a
 * literal space or tab immediately before a break is stripped by intermediate servers,
 * so it has to be re-encoded as `=20`/`=09`, costing two more columns. Reserving those
 * up front means the escape can never push the line over the limit.
 */
function wrapQuotedPrintableLine(tokens: string[]): string {
  const contentBudget = 73;

  const lines: string[] = [];
  let current = '';

  const flush = (soft: boolean) => {
    // Trailing whitespace does not survive transit, so encode it explicitly. This
    // applies to the final line too: a soft break is not the only thing that can leave
    // whitespace exposed at the end of a line.
    if (current.endsWith(' ')) {
      current = `${current.slice(0, -1)}=20`;
    } else if (current.endsWith('\t')) {
      current = `${current.slice(0, -1)}=09`;
    }

    lines.push(soft ? `${current}=` : current);
    current = '';
  };

  for (const token of tokens) {
    if (current.length + token.length > contentBudget) {
      flush(true);
    }
    current += token;
  }

  flush(false);
  return lines.join('\n');
}

/**
 * Characters an RFC 2047 "Q" encoded-word may carry literally in every position,
 * including a display name (§5, rule 3). Using the strictest set for subjects too
 * keeps one encoder valid wherever a header value ends up.
 */
const Q_LITERAL = /^[A-Za-z0-9!*+\-/]$/;

/**
 * Payload of one encoded-word. RFC 2047 §2 allows 75 characters per word and 76 per
 * line; 40 plus the 12 of `=?UTF-8?Q?…?=` leaves room for the header name on the
 * first line.
 */
const ENCODED_WORD_PAYLOAD = 40;

/**
 * attribute-char from RFC 2231 §7: a token character of RFC 2045 other than `*`, `'`
 * and `%`. Note that `encodeURIComponent` leaves `'`, `(`, `)` and `*` alone, so it
 * cannot be used for this.
 */
const ATTRIBUTE_CHAR = /^[A-Za-z0-9!#$&+\-.^_`{|}~]$/;

/**
 * Longest `%XX`-encoded segment of an RFC 2231 parameter: ` filename*0*=UTF-8''` takes
 * 20 characters and the `;` after it one more, which keeps the line within 78.
 */
const PARAMETER_SEGMENT = 56;

/**
 * The line length RFC 5322 §2.1.1 asks header lines to keep to.
 */
const LINE_LENGTH = 78;

/**
 * The longest line RFC 5322 §2.1.1 allows, not counting the line break.
 */
const MAX_LINE_LENGTH = 998;

/**
 * Make user text safe to place in a header.
 *
 * Subjects, sender names and filenames come from user content. A CR or LF there would
 * end the header early, so whatever follows lands in a header of its own or in the
 * body; each becomes a space, as do tabs. Other control characters have no visible
 * form and are dropped: a NUL in a decoded subject is enough to break some receiving
 * systems.
 */
function sanitizeHeaderText(value: string): string {
  // Matching control characters is the point of this pattern.
  // eslint-disable-next-line no-control-regex
  return value.replace(/\r\n|[\r\n\t]/g, ' ').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
}

/**
 * Whether text can go into a header as it is: printable ASCII, and without `=?`,
 * which a client could misread as the start of an encoded-word.
 */
function isPlainAscii(value: string): boolean {
  return /^[\x20-\x7E]*$/.test(value) && !value.includes('=?');
}

/**
 * Wrap text in a quoted-string (RFC 5322 §3.2.4), escaping `"` and `\`.
 */
function quoteString(value: string): string {
  return `"${value.replace(/(["\\])/g, '\\$1')}"`;
}

/**
 * Fold ASCII text so header lines stay within 78 characters where spaces allow it.
 *
 * The text is cut into chunks of a word with the spaces before it, and a fold goes
 * before a chunk, so its leading space is the one the fold sits on. Every line then
 * carries a word: a line of nothing but spaces is obsolete syntax, and a relay that
 * trims trailing whitespace turns it into the blank line that ends the header section.
 * Unfolding (RFC 5322 §2.2.3) removes only the line breaks, so the text reads back
 * unchanged.
 *
 * Returns `null` when a single chunk cannot fit within 998 characters.
 */
function foldAtSpaces(text: string, prefixLength: number): string | null {
  if (prefixLength + text.length <= LINE_LENGTH) {
    return text;
  }

  // Trailing spaces stay with the last word, so they never form a line of their own.
  const chunks = text.match(/ *[^ ]+ *$| *[^ ]+/g);
  if (!chunks) {
    return text;
  }

  const lines: string[] = [];
  let current = '';
  let used = prefixLength;

  for (const chunk of chunks) {
    // A chunk opening a continuation line starts with the space the fold sits on.
    if (current.length > 0 && used + current.length + chunk.length > LINE_LENGTH && chunk.startsWith(' ')) {
      lines.push(current);
      current = '';
      used = 0;
    }
    current += chunk;
    if (used + current.length > MAX_LINE_LENGTH) {
      return null;
    }
  }
  lines.push(current);

  return lines.join('\n');
}

/**
 * Encode a header value for the wire (RFC 2047).
 *
 * RFC 5322 headers are ASCII: raw UTF-8 needs SMTPUTF8 (RFC 6532), which SES does not
 * support, so non-ASCII text goes out as "Q" encoded-words. Plain ASCII is left as it
 * is, only folded when long; a run without spaces too long to fit on one line is
 * encoded instead, as encoded-words can always be split. `prefixLength` is the length
 * of what precedes the value on its first line, such as `Subject: `.
 *
 * Words are split on character boundaries, as §5 requires, each on a line of its own.
 */
export function encodeHeaderValue(value: string, prefixLength = 0): string {
  const text = sanitizeHeaderText(value);

  if (isPlainAscii(text)) {
    const folded = foldAtSpaces(text, prefixLength);
    if (folded !== null) {
      return folded;
    }
  }

  const words: string[] = [];
  let current = '';

  for (const char of text) {
    let token: string;
    if (char === ' ') {
      token = '_';
    } else if (Q_LITERAL.test(char)) {
      token = char;
    } else {
      token = Array.from(utf8.encode(char), byte => `=${hexByte(byte)}`).join('');
    }

    if (current.length > 0 && current.length + token.length > ENCODED_WORD_PAYLOAD) {
      words.push(current);
      current = '';
    }
    current += token;
  }
  words.push(current);

  // Whitespace between adjacent encoded-words is dropped when decoding (§6.2), so
  // folding here adds nothing to the text; spaces inside it travel as `_`.
  return words.map(word => `=?UTF-8?Q?${word}?=`).join('\n ');
}

/**
 * Format an address with an optional display name, as for `From` or `To`.
 *
 * A name with RFC 5322 specials (a comma, a dot, parentheses…) has to be quoted, or
 * `Jane, from Acme <a@b.c>` reads as two addresses and the header stops being
 * valid. Non-ASCII names become encoded-words instead, which cannot appear inside
 * quotes.
 */
export function formatMailbox(name: string | undefined, email: string): string {
  const displayName = sanitizeHeaderText(name ?? '').trim();

  if (!displayName) {
    return email;
  }

  if (!isPlainAscii(displayName)) {
    return `${encodeHeaderValue(displayName)} <${email}>`;
  }

  // atext from RFC 5322 §3.2.3, plus the spaces between words of a phrase.
  if (/^[A-Za-z0-9!#$%&'*+\-/=?^_`{|}~ ]+$/.test(displayName)) {
    return `${displayName} <${email}>`;
  }

  return `${quoteString(displayName)} <${email}>`;
}

/**
 * Format the `filename` parameter of a `Content-Disposition` header.
 *
 * ASCII names go in a quoted-string. Anything else uses RFC 2231: the UTF-8 bytes
 * `%XX`-encoded, split into numbered segments (`filename*0*`, `filename*1*`…) when long,
 * each on its own line. Segments end on character boundaries: the standard allows a
 * character to span two, but decoders that work segment by segment would garble it.
 * The caller puts the result on a line of its own, after `attachment;` or `inline;`.
 */
export function formatFilenameParameter(filename: string): string {
  const name = sanitizeHeaderText(filename);

  if (isPlainAscii(name)) {
    return `filename=${quoteString(name)}`;
  }

  const segments: string[] = [];
  let current = '';

  for (const char of name) {
    const token = ATTRIBUTE_CHAR.test(char)
      ? char
      : Array.from(utf8.encode(char), byte => `%${hexByte(byte)}`).join('');

    if (current.length > 0 && current.length + token.length > PARAMETER_SEGMENT) {
      segments.push(current);
      current = '';
    }
    current += token;
  }
  segments.push(current);

  if (segments.length === 1) {
    return `filename*=UTF-8''${segments[0]}`;
  }

  return segments
    .map((segment, index) => (index === 0 ? `filename*0*=UTF-8''${segment}` : `filename*${index}*=${segment}`))
    .join(';\n ');
}

export interface MimeAttachment {
  filename: string;
  /** Base64 encoded */
  content: string;
  contentType: string;
  contentId?: string;
  disposition?: 'attachment' | 'inline';
}

export interface Mailbox {
  name?: string;
  email: string;
}

export interface RawMessageParams {
  from: Mailbox;
  to: Mailbox;
  subject: string;
  html: string;
  reply?: string;
  /** Written as given, after the standard headers; built by EmailHeaderService.buildEmailHeaders */
  headers?: Record<string, string> | null;
  attachments?: MimeAttachment[] | null;
}

/** field-name of RFC 5322 §3.6.8: printable ASCII other than the colon */
const HEADER_NAME = /^[\x21-\x39\x3B-\x7E]+$/;

/**
 * Refuse a value that would end its header line early. Every value here was validated when
 * it was accepted, but emails are stored and sent later, so rows written before a check
 * existed (or by another path) are checked again where the line is written.
 */
function assertSingleLine(label: string, value: string): void {
  if (/[\r\n]/.test(value)) {
    throw new Error(`${label} cannot contain line breaks`);
  }
}

/**
 * Break base64 content into fixed-width lines to comply with RFC 5322's line limit.
 *
 * Base64 is a fixed alphabet with no significant whitespace, so it can be split at any
 * offset. Text and HTML parts do not go through here — they are quoted-printable
 * encoded, which breaks lines with soft breaks the recipient's client removes.
 */
function breakLongLines(input: string, maxLineLength: number): string {
  const result = [];
  for (let i = 0; i < input.length; i += maxLineLength) {
    result.push(input.substring(i, i + maxLineLength));
  }
  return result.join('\n');
}

/**
 * The full MIME message: headers, a text and an HTML alternative, and attachments. Lines
 * end in a bare LF, which SES normalizes (see `encodeQuotedPrintable`). Throws when a header
 * or attachment field would inject lines.
 */
export function buildRawMessage({from, to, subject, html, reply, headers, attachments}: RawMessageParams): string {
  assertSingleLine('From address', from.email);
  assertSingleLine('To address', to.email);
  assertSingleLine('Reply-To address', reply ?? '');

  for (const [name, value] of Object.entries(headers ?? {})) {
    if (!HEADER_NAME.test(name)) {
      throw new Error(`Header name "${name}" contains invalid characters`);
    }
    assertSingleLine(`Header ${name}`, value);
  }

  for (const attachment of attachments ?? []) {
    for (const field of [attachment.filename, attachment.contentType, attachment.contentId ?? '']) {
      assertSingleLine('Attachment header fields', field);
    }
  }

  const altBoundary = `----=_AltPart_${Math.random().toString(36).substring(2)}`;
  const mixedBoundary = attachments?.some(a => (a.disposition ?? 'attachment') === 'attachment')
    ? `----=_MixedPart_${Math.random().toString(36).substring(2)}`
    : null;
  const relatedBoundary = attachments?.some(a => a.disposition === 'inline')
    ? `----=_RelatedPart_${Math.random().toString(36).substring(2)}`
    : null;

  let rootContentType = `multipart/alternative; boundary="${altBoundary}"`;
  if (mixedBoundary) {
    rootContentType = `multipart/mixed; boundary="${mixedBoundary}"`;
  } else if (relatedBoundary) {
    rootContentType = `multipart/related; boundary="${relatedBoundary}"`;
  }

  // Empties are filtered out: per RFC 5322 §2.1 a blank line ends the header section, so one
  // here would push the headers after it (notably List-Unsubscribe) into the body.
  const extraHeaderLines = Object.entries(headers ?? {}).map(([key, value]) => `${key}: ${value}`);
  const extraHeaders = extraHeaderLines.length > 0 ? `\n${extraHeaderLines.join('\n')}` : '';

  let rawMessage = `From: ${formatMailbox(from.name, from.email)}
To: ${formatMailbox(to.name, to.email)}
Reply-To: ${reply || from.email}
Subject: ${encodeHeaderValue(subject, 'Subject: '.length)}
MIME-Version: 1.0
Content-Type: ${rootContentType}${extraHeaders}

`;

  if (mixedBoundary) {
    rawMessage += `--${mixedBoundary}\n`;
    if (relatedBoundary) {
      rawMessage += `Content-Type: multipart/related; boundary="${relatedBoundary}"\n\n`;
      rawMessage += `--${relatedBoundary}\n`;
    }
  } else if (relatedBoundary) {
    rawMessage += `--${relatedBoundary}\n`;
  }

  // Nested: this next part is the alternative container
  if (mixedBoundary || relatedBoundary) {
    rawMessage += `Content-Type: multipart/alternative; boundary="${altBoundary}"\n\n`;
  }

  // The plain-text alternative comes first: `multipart/alternative` is ordered
  // least-rich to most-rich (RFC 2046 §5.1.4), and clients render the last part they
  // can display. Emitting these the other way round would show plain text to everyone.
  //
  // Skipped entirely when the conversion yields nothing (an image-only email, say).
  // An empty text part is worse than no text part: it is the exact shape of the
  // filter-evasion message the spam rules are looking for.
  const plainText = htmlToPlainText(html);
  if (plainText.trim().length > 0) {
    rawMessage += `--${altBoundary}
Content-Type: text/plain; charset=utf-8
Content-Transfer-Encoding: quoted-printable

${encodeQuotedPrintable(plainText)}
`;
  }

  rawMessage += `--${altBoundary}
Content-Type: text/html; charset=utf-8
Content-Transfer-Encoding: quoted-printable

${encodeQuotedPrintable(html)}
--${altBoundary}--
`;

  if (relatedBoundary) {
    const inlineAttachments = attachments?.filter(a => a.disposition === 'inline') ?? [];
    for (const attachment of inlineAttachments) {
      rawMessage += `\n--${relatedBoundary}
Content-Type: ${attachment.contentType}
Content-Transfer-Encoding: base64
Content-ID: <${attachment.contentId || attachment.filename}>
Content-Disposition: inline;
 ${formatFilenameParameter(attachment.filename)}

${breakLongLines(attachment.content, 76)}`;
    }
    rawMessage += `\n--${relatedBoundary}--`;
  }

  if (mixedBoundary) {
    const regularAttachments = attachments?.filter(a => (a.disposition ?? 'attachment') === 'attachment') ?? [];
    for (const attachment of regularAttachments) {
      rawMessage += `\n--${mixedBoundary}
Content-Type: ${attachment.contentType}
Content-Transfer-Encoding: base64
Content-Disposition: attachment;
 ${formatFilenameParameter(attachment.filename)}

${breakLongLines(attachment.content, 76)}`;
    }
    rawMessage += `\n--${mixedBoundary}--`;
  }

  return rawMessage;
}
