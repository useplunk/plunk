import {afterEach, describe, expect, it, vi} from 'vitest';

import {maxMessageBytes} from '../attachments.js';
import {ActionSchemas} from '../schemas/index.js';

const parse = (attachment: Record<string, unknown>) =>
  ActionSchemas.send.safeParse({
    to: 'ana@acme.com',
    subject: 'Hi',
    body: '<p>Hi</p>',
    attachments: [{filename: 'a.txt', content: 'aGVsbG8=', ...attachment}],
  });

/**
 * Attachment fields are written into MIME part headers as they are, so anything that could end
 * a header line has to be refused before the message is built.
 */
describe('send attachments', () => {
  it.each(['application/pdf', 'text/plain; charset=utf-8', 'application/vnd.ms-excel'])('accepts %s', contentType => {
    expect(parse({contentType}).success).toBe(true);
  });

  it.each([
    'text/plain\r\nX-Injected: 1\r\nContent-Transfer-Encoding: 7bit',
    'text/plain\nX-Injected: 1',
    'text/plain\rX-Injected: 1',
    'text/plain\0',
  ])('refuses a content type with control characters: %j', contentType => {
    expect(parse({contentType}).success).toBe(false);
  });
});

describe('attachment limits', () => {
  const MB = 1024 * 1024;
  const send = (sizes: number[]) =>
    ActionSchemas.send.safeParse({
      to: 'ana@acme.com',
      subject: 'Hi',
      body: '<p>Hi</p>',
      attachments: sizes.map(bytes => ({
        filename: 'a.bin',
        contentType: 'application/octet-stream',
        content: Buffer.alloc(bytes).toString('base64'),
      })),
    }).success;

  afterEach(() => vi.unstubAllEnvs());

  it.each([undefined, ''])('is 10 attachments and 10 MB when the variables are %j', value => {
    vi.stubEnv('MAX_ATTACHMENT_SIZE_MB', value);
    vi.stubEnv('MAX_ATTACHMENTS_COUNT', value);

    expect(send(Array(10).fill(1))).toBe(true);
    expect(send(Array(11).fill(1))).toBe(false);
    expect(send([9 * MB])).toBe(true);
    expect(send([11 * MB])).toBe(false);
  });

  it('leaves room in a message for attachments at the limit', () => {
    vi.stubEnv('MAX_ATTACHMENT_SIZE_MB', '25');
    const encoded = Buffer.alloc(25 * MB).toString('base64').length;

    expect(send([24 * MB])).toBe(true);
    expect(maxMessageBytes()).toBeGreaterThan((encoded * 78) / 76);
  });
});
