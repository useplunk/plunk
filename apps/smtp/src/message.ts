import type {Attachment, HeaderLines} from 'mailparser';

import {REJECTED, SmtpError} from './errors.js';

// Set by the API itself, or carried in its own fields (Reply-To goes in `reply`)
const STANDARD_HEADERS = new Set([
  'from',
  'to',
  'cc',
  'bcc',
  'subject',
  'date',
  'message-id',
  'mime-version',
  'content-type',
  'content-transfer-encoding',
  'reply-to',
  'return-path',
  'received',
  'dkim-signature',
]);

// RFC 5322 header name validation: printable ASCII except colon and space
const HEADER_NAME_REGEX = /^[!-9;-~]+$/;
const MAX_CUSTOM_HEADERS = 50;
const MAX_HEADER_VALUE_LENGTH = 998;

export interface ApiAttachment {
  filename: string;
  content: string;
  contentType: string;
  contentId?: string;
  disposition?: 'inline';
}

/**
 * Custom headers for /v1/send, read from the raw header lines. mailparser's
 * `headers` map is no use here: it folds List-Unsubscribe, List-Unsubscribe-Post
 * and List-Id into one `list` object, parses Sender into an address object and
 * renames X-Priority, so the sender's own headers would arrive as
 * `[object Object]`. The raw lines keep each name and value as sent.
 *
 * Throws an SmtpError for a header the API would refuse.
 */
export function extractCustomHeaders(headerLines: HeaderLines): Record<string, string> {
  const headers: Record<string, string> = {};
  const nameByLowerName = new Map<string, string>();

  for (const {key, line} of headerLines) {
    if (STANDARD_HEADERS.has(key)) {
      continue;
    }

    const colon = line.indexOf(':');
    const name = line.slice(0, colon).trim();
    // Unfolding (RFC 5322 §2.2.3) removes the line breaks and keeps the whitespace after them
    const value = line
      .slice(colon + 1)
      .replace(/\r?\n(?=[ \t])/g, '')
      .trim();

    if (!HEADER_NAME_REGEX.test(name)) {
      throw new SmtpError(`Invalid header name: ${name}`, REJECTED);
    }

    // A repeated header becomes one comma-separated value under the first spelling
    const existingName = nameByLowerName.get(key);
    if (existingName !== undefined) {
      headers[existingName] = `${headers[existingName]}, ${value}`;
    } else {
      if (nameByLowerName.size >= MAX_CUSTOM_HEADERS) {
        throw new SmtpError(`Too many custom headers (max ${MAX_CUSTOM_HEADERS})`, REJECTED);
      }
      nameByLowerName.set(key, name);
      headers[name] = value;
    }

    const finalName = nameByLowerName.get(key)!;
    if (headers[finalName]!.length > MAX_HEADER_VALUE_LENGTH) {
      throw new SmtpError(`Header value too long for ${finalName} (max ${MAX_HEADER_VALUE_LENGTH} characters)`, REJECTED);
    }
  }

  return headers;
}

/**
 * Attachments for /v1/send. A part whose Content-ID the HTML points at (`cid:`,
 * kept by parsing with `keepCidLinks`) is sent inline so the image stays in the
 * body. Matching on the HTML rather than on the part's disposition matters:
 * Apple Mail and Outlook give ordinary attachments a Content-ID too, and sending
 * those inline would hide them from the recipient.
 */
export function toApiAttachments(attachments: Attachment[], html: string | false | undefined): ApiAttachment[] {
  return attachments.map(attachment => {
    const base = {
      filename: attachment.filename || 'attachment',
      content: attachment.content.toString('base64'),
      contentType: attachment.contentType,
    };

    const cid = attachment.cid;
    if (cid && html && html.includes(`cid:${cid}`)) {
      return {...base, contentId: cid, disposition: 'inline' as const};
    }
    return base;
  });
}
