import {describe, expect, it} from 'vitest';

import {ActionSchemas} from '../schemas/index.js';

const parse = (headers: Record<string, string>) =>
  ActionSchemas.send.safeParse({to: 'ana@acme.com', subject: 'Hi', body: '<p>Hi</p>', headers});

/**
 * Custom headers are written into the message as they are, and the send refuses a name RFC 5322
 * does not allow, so the API refuses it first instead of queuing an email that can only fail.
 */
describe('send headers', () => {
  it.each(['X-Campaign', 'X-Entity-Ref-ID', 'List-Id'])('accepts the name %s', name => {
    expect(parse({[name]: 'value'}).success).toBe(true);
  });

  it.each(['X Campaign', 'X:Campaign', 'X-Kampagne-ä', 'X-A\r\nBcc'])('refuses the name %j', name => {
    expect(parse({[name]: 'value'}).success).toBe(false);
  });

  it('refuses a value with a line break', () => {
    expect(parse({'X-A': 'a\r\nBcc: x@y.z'}).success).toBe(false);
  });
});
