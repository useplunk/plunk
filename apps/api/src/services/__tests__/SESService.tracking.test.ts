import {afterEach, describe, expect, it, vi} from 'vitest';

const sendRawEmail = vi.fn(async (_params: {ConfigurationSetName?: string}) => ({MessageId: 'id'}));

vi.mock('@aws-sdk/client-ses', () => ({
  SES: class {
    sendRawEmail = sendRawEmail;
  },
}));

/** SESService as an instance with (or without) a no-tracking configuration set loads it */
async function loadSendRaw(noTrackingSet: string) {
  vi.resetModules();
  vi.doMock('../../app/constants.js', async importOriginal => ({
    ...(await importOriginal<typeof import('../../app/constants.js')>()),
    SES_CONFIGURATION_SET: 'tracked-set',
    SES_CONFIGURATION_SET_NO_TRACKING: noTrackingSet,
    TRACKING_TOGGLE_ENABLED: noTrackingSet !== '',
  }));
  return (await import('../SESService.js')).sendRaw;
}

const message = {raw: 'x', source: 'hello@acme.test', destination: 'ana@acme.test'};

/** What `sendRaw` reports is stored on the email, so it must match the configuration set SES was given. */
describe('SESService - tracking', () => {
  afterEach(() => {
    vi.doUnmock('../../app/constants.js');
    sendRawEmail.mockClear();
  });

  it.each([
    {noTrackingSet: 'untracked-set', tracking: true, tracked: true, set: 'tracked-set'},
    {noTrackingSet: 'untracked-set', tracking: false, tracked: false, set: 'untracked-set'},
    // Without a no-tracking set, SES tracks the email even though it was asked not to
    {noTrackingSet: '', tracking: false, tracked: true, set: 'tracked-set'},
  ])('reports $tracked for tracking: $tracking with no-tracking set "$noTrackingSet"', async c => {
    const sendRaw = await loadSendRaw(c.noTrackingSet);

    await expect(sendRaw({...message, tracking: c.tracking})).resolves.toEqual({messageId: 'id', tracked: c.tracked});
    expect(sendRawEmail.mock.calls[0]![0].ConfigurationSetName).toBe(c.set);
  });
});
