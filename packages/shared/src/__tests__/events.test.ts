import {describe, expect, it} from 'vitest';

import {isReservedEvent} from '../events.js';

describe('isReservedEvent', () => {
  it.each(['email.custom', 'contact.subscribed', 'contact.unsubscribed', 'segment.vip-users.entry', 'segment.vip.exit'])(
    'reserves %s',
    name => expect(isReservedEvent(name)).toBe(true),
  );

  it.each([
    'contact.created',
    'segment.created',
    'segment.premium',
    'segment.vip-users.updated',
    'emails.sent',
    'contacts.subscribed',
    'segments.entry',
    'purchase.completed',
  ])('leaves %s to customers', name => expect(isReservedEvent(name)).toBe(false));
});
