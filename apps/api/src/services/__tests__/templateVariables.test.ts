import {decodePayload} from '@plunk/shared';
import {describe, expect, it} from 'vitest';

import {DASHBOARD_URI} from '../../app/constants';
import {templateVariables} from '../templateVariables';

const contact = {id: 'c1', email: 'real@example.com', data: {firstName: 'John', name: 'Stored Name'}};

describe('templateVariables', () => {
  it('exposes the contact data at the top level and under data.', () => {
    const variables = templateVariables(contact);

    expect(variables.firstName).toBe('John');
    expect(variables.data).toEqual({...contact.data, plunk_id: 'c1', plunk_email: 'real@example.com', locale: null});
    expect(variables.locale).toBeNull();
  });

  it('keeps a contact field named event outside workflows, where there is no event', () => {
    const variables = templateVariables({...contact, data: {event: 'Launch party'}});

    expect(variables.event).toBe('Launch party');
  });

  it("keeps a request's fields from standing in for a system key under data. too", () => {
    const variables = templateVariables(contact, {transient: {email: 'fake@example.com'}});

    expect((variables.data as Record<string, unknown>).email).toBeUndefined();
  });

  it("keeps a request's id under data., while id stays the contact's", () => {
    const variables = templateVariables(contact, {transient: {id: 'order-123'}});

    expect((variables.data as Record<string, unknown>).id).toBe('order-123');
    expect(variables.id).toBe('c1');
  });

  it("unwraps a request's non-persistent fields, which override stored data", () => {
    const variables = templateVariables(contact, {
      transient: {resetToken: {value: 'temp123', persistent: false}, name: 'Override Name'},
    });

    expect(variables.resetToken).toBe('temp123');
    expect(variables.name).toBe('Override Name');
    expect((variables.data as Record<string, unknown>).resetToken).toBe('temp123');
  });

  it('never lets request or event data override the system variables', () => {
    const variables = templateVariables(contact, {
      transient: {plunk_id: 'fake-id', plunk_email: 'fake@example.com', email: 'fake@example.com'},
      event: {email: 'other@example.com', unsubscribeUrl: 'https://evil.test'},
    });

    expect(variables).toMatchObject({
      plunk_id: 'c1',
      plunk_email: 'real@example.com',
      id: 'c1',
      email: 'real@example.com',
      unsubscribeUrl: `${DASHBOARD_URI}/unsubscribe/c1`,
    });
  });

  it('exposes the event data at the top level and under event.', () => {
    const variables = templateVariables(contact, {event: {orderId: 'A-1'}});

    expect(variables.orderId).toBe('A-1');
    expect(variables.event).toEqual({orderId: 'A-1'});
  });

  it('attributes the list management links to the email they are sent in', () => {
    const variables = templateVariables(contact, {sourceEmailId: 'e1'});

    expect(variables.manageUrl).toBe(`${DASHBOARD_URI}/manage/c1?e=e1`);
  });
});

describe('decodePayload', () => {
  it('unwraps non-persistent fields and leaves the rest as sent', () => {
    expect(decodePayload({orderId: {value: '12345', persistent: false}, plan: 'pro', meta: {value: 1}})).toEqual({
      orderId: '12345',
      plan: 'pro',
      meta: {value: 1},
    });
  });
});
