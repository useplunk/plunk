import {simpleParser} from 'mailparser';
import {describe, expect, it} from 'vitest';

import {extractCustomHeaders, toApiAttachments} from '../message.js';

const PNG = 'iVBORw0KGgo=';

function message(headers: string[], body: string[] = ['Content-Type: text/plain', '', 'Hello']): string {
  return [
    'From: Shop <news@example.com>',
    'To: someone@example.org',
    'Subject: Test',
    'MIME-Version: 1.0',
    ...headers,
    ...body,
    '',
  ].join('\r\n');
}

// Parsed the way the relay parses it
const parse = (raw: string) => simpleParser(raw, {keepCidLinks: true});

describe('extractCustomHeaders', () => {
  it('keeps List-* and Sender headers as sent instead of [object Object]', async () => {
    const parsed = await parse(
      message([
        'Sender: bulk@example.com',
        'List-Unsubscribe: <https://example.com/u?id=1>, <mailto:u@example.com>',
        'List-Unsubscribe-Post: List-Unsubscribe=One-Click',
        'List-Id: News <news.example.com>',
        'X-Priority: 1',
        'X-Campaign: dec-2026',
      ]),
    );

    expect(extractCustomHeaders(parsed.headerLines)).toEqual({
      'Sender': 'bulk@example.com',
      'List-Unsubscribe': '<https://example.com/u?id=1>, <mailto:u@example.com>',
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      'List-Id': 'News <news.example.com>',
      'X-Priority': '1',
      'X-Campaign': 'dec-2026',
    });
  });

  it('leaves out the headers the API sets itself', async () => {
    const parsed = await parse(message(['Reply-To: reply@example.com', 'Date: Mon, 7 Dec 2026 10:00:00 +0000']));

    expect(extractCustomHeaders(parsed.headerLines)).toEqual({});
  });

  it('unfolds a header written over several lines', async () => {
    const parsed = await parse(
      message(['List-Unsubscribe: <https://example.com/u?id=1>,', '\t<mailto:u@example.com>']),
    );

    expect(extractCustomHeaders(parsed.headerLines)).toEqual({
      'List-Unsubscribe': '<https://example.com/u?id=1>,\t<mailto:u@example.com>',
    });
  });

  it('joins a repeated header into one value', async () => {
    const parsed = await parse(message(['X-Tag: one', 'x-tag: two']));

    expect(extractCustomHeaders(parsed.headerLines)).toEqual({'X-Tag': 'one, two'});
  });

  it('rejects more than 50 custom headers', async () => {
    const parsed = await parse(message(Array.from({length: 51}, (_, i) => `X-Header-${i}: v`)));

    expect(() => extractCustomHeaders(parsed.headerLines)).toThrow('Too many custom headers (max 50)');
  });

  it('rejects a value over 998 characters', async () => {
    const parsed = await parse(message([`X-Long: ${'a'.repeat(999)}`]));

    expect(() => extractCustomHeaders(parsed.headerLines)).toThrow('Header value too long for X-Long');
  });
});

describe('toApiAttachments', () => {
  const related = (attachmentHeaders: string[]) => [
    'Content-Type: multipart/related; boundary="b"',
    '',
    '--b',
    'Content-Type: text/html',
    '',
    '<p><img src="cid:logo@example.com"></p>',
    '--b',
    'Content-Type: image/png',
    ...attachmentHeaders,
    'Content-Transfer-Encoding: base64',
    '',
    PNG,
    '--b--',
  ];

  it('sends an image the HTML points at inline, with its Content-ID', async () => {
    const parsed = await parse(
      message([], related(['Content-ID: <logo@example.com>', 'Content-Disposition: inline; filename=logo.png'])),
    );

    expect(parsed.html).toContain('src="cid:logo@example.com"');
    expect(toApiAttachments(parsed.attachments, parsed.html)).toEqual([
      {
        filename: 'logo.png',
        content: PNG,
        contentType: 'image/png',
        contentId: 'logo@example.com',
        disposition: 'inline',
      },
    ]);
  });

  it('keeps an attachment with a Content-ID the HTML does not use as a regular attachment', async () => {
    const parsed = await parse(
      message(
        [],
        [
          'Content-Type: multipart/mixed; boundary="b"',
          '',
          '--b',
          'Content-Type: text/html',
          '',
          '<p>Invoice attached</p>',
          '--b',
          'Content-Type: application/pdf',
          'Content-ID: <invoice@example.com>',
          'Content-Disposition: attachment; filename=invoice.pdf',
          'Content-Transfer-Encoding: base64',
          '',
          'JVBERi0=',
          '--b--',
        ],
      ),
    );

    expect(toApiAttachments(parsed.attachments, parsed.html)).toEqual([
      {filename: 'invoice.pdf', content: 'JVBERi0=', contentType: 'application/pdf'},
    ]);
  });
});
