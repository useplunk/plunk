import {beforeEach, describe, expect, it, vi} from 'vitest';

const sendRawEmail = vi.fn();

vi.mock('@aws-sdk/client-ses', () => ({
  SES: class {
    sendRawEmail = sendRawEmail;
  },
}));

const {sendRawEmail: send} = await import('../SESService');

const base = {
  from: {name: 'Acme', email: 'hello@acme.com'},
  to: {email: 'ana@acme.com'},
  subject: 'Hi',
  html: '<p>Hi</p>',
};

const attachment = {filename: 'a.txt', content: 'aGVsbG8=', contentType: 'text/plain'};

/**
 * Attachments are stored and sent later by the worker, so the API schema is not the only way in:
 * the MIME builder refuses header fields that would inject headers.

 */
describe('SESService - sendRawEmail attachment headers', () => {
  beforeEach(() => {
    sendRawEmail.mockReset().mockResolvedValue({MessageId: 'id'});
  });

  it('sends a clean attachment', async () => {
    await expect(send({...base, attachments: [attachment]})).resolves.toMatchObject({messageId: 'id'});
  });

  it.each([
    {contentType: 'text/plain\r\nX-Injected: 1'},
    {contentType: 'text/plain\nX-Injected: 1'},
    {filename: 'a.txt\r\nX-Injected: 1'},
    {contentId: 'logo\nX-Injected: 1', disposition: 'inline' as const},
  ])('refuses %j without sending', async override => {
    await expect(send({...base, attachments: [{...attachment, ...override}]})).rejects.toThrow('line breaks');
    expect(sendRawEmail).not.toHaveBeenCalled();
  });

  it.each([{'X-Custom': 'a\r\nBcc: victim@example.com'}, {'X-Custom': 'a\nBcc: victim@example.com'}])(
    'refuses a header value with a line break: %j',
    async headers => {
      await expect(send({...base, headers})).rejects.toThrow('line breaks');
      expect(sendRawEmail).not.toHaveBeenCalled();
    },
  );

  it('refuses a header name that is not a field name', async () => {
    await expect(send({...base, headers: {'X-Bad: injected\nX-Other': 'v'}})).rejects.toThrow('invalid characters');
    expect(sendRawEmail).not.toHaveBeenCalled();
  });
});
