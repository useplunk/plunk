import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

vi.mock('../../app/constants.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../app/constants.js')>()),
  NTFY_URL: 'http://ntfy/alerts',
}));

import {NtfyService} from '../NtfyService.js';

const fetchMock = vi.fn();

function sentHeaders() {
  expect(fetchMock).toHaveBeenCalledOnce();
  const [, init] = fetchMock.mock.calls[0] as [string, {headers: Record<string, string>}];
  return init.headers;
}

describe('NtfyService push', () => {
  beforeEach(() => {
    fetchMock.mockReset().mockResolvedValue({ok: true});
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each<[string, () => Promise<void>]>([
    ['signup', () => NtfyService.notifyUserSignup('a@example.com', 'u1')],
    ['OAuth signup', () => NtfyService.notifyUserOAuthSignup('a@example.com', 'u1', 'GitHub')],
    ['subscription started', () => NtfyService.notifySubscriptionStarted('P', 'p1', 's1')],
    ['subscription cancelled', () => NtfyService.notifySubscriptionCancelled('P', 'p1', 's1')],
    ['invoice paid', () => NtfyService.notifyInvoicePaid('P', 'p1')],
    ['payment failed', () => NtfyService.notifyPaymentFailed('P', 'p1')],
    ['disabled for payment', () => NtfyService.notifyProjectDisabledForPayment('P', 'p1')],
    ['disabled for security', () => NtfyService.notifyProjectDisabledForSecurity('P', 'p1', ['phishing'])],
    ['phishing review', () => NtfyService.notifyPhishingReview('P', 'p1', 'finding')],
    ['card failed', () => NtfyService.notifyCardVerificationFailed('P', 'p1', 'declined')],
    ['card needs action', () => NtfyService.notifyCardVerificationRequiresAction('P', 'p1', 'sca')],
    ['card recovered', () => NtfyService.notifyCardVerificationRecovered('P', 'p1')],
    ['card stalled', () => NtfyService.notifyCardVerificationStalled('P', 'p1', 'PENDING', 30, false)],
    ['card stalled for a day', () => NtfyService.notifyCardVerificationStalled('P', 'p1', 'PENDING', 1500, true)],
    ['early fraud warning', () => NtfyService.notifyEarlyFraudWarning('ch_1', 'fraudulent', null, null)],
  ])('pushes %s', async (_name, notify) => {
    await notify();

    expect(sentHeaders()).not.toHaveProperty('UnifiedPush');
  });

  it.each<[string, () => Promise<void>]>([
    ['segment deleted', () => NtfyService.notifySegmentDeleted('S', 'P', 'p1')],
    ['domain verified', () => NtfyService.notifyDomainVerified('example.com', 'P', 'p1')],
    ['workflow failed', () => NtfyService.notifyWorkflowExecutionFailed('W', 'P', 'p1', 'a@example.com', 'boom')],
  ])('stores %s without forwarding it upstream', async (_name, notify) => {
    await notify();

    expect(sentHeaders().UnifiedPush).toBe('1');
  });
});
