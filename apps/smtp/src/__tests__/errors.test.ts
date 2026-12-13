import {describe, expect, it} from 'vitest';

import {fromApiError} from '../errors.js';

const apiError = (message: string, errors?: {field: string; message: string}[]) =>
  JSON.stringify({success: false, error: {code: 'X', message, statusCode: 400, errors}});

describe('fromApiError', () => {
  it.each([400, 403, 409, 422])('refuses for good on %i, so the client does not send it again', status => {
    expect(fromApiError(status, apiError('No')).responseCode).toBe(554);
  });

  it.each([429, 500, 503])('asks the client to try again on %i', status => {
    expect(fromApiError(status, apiError('Later')).responseCode).toBe(451);
  });

  it('passes on what the API said', () => {
    expect(fromApiError(403, apiError('Project is disabled')).message).toContain('Project is disabled');
  });

  it('names the fields that failed validation', () => {
    const body = apiError('Request validation failed', [{field: 'attachments', message: 'Too large'}]);
    expect(fromApiError(422, body).message).toContain('attachments: Too large');
  });

  it('answers on one line whatever came back', () => {
    const messages = [fromApiError(400, apiError('a\r\n250 OK')).message, fromApiError(502, '<html>\nBad').message];
    for (const message of messages) expect(message).not.toMatch(/[\r\n]/);
  });
});
