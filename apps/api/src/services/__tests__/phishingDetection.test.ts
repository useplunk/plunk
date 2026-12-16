import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {MembershipService} from '../MembershipService';
import {NtfyService} from '../NtfyService';
import {SecurityService} from '../SecurityService';
import {contentFingerprint, parsePhishingVerdict} from '../../utils/phishingModel';
import {redis} from '../../database/redis';
import {factories, getPrismaClient} from '../../../../../test/helpers';

vi.mock('../../app/constants.js', async () => {
  const actual = await vi.importActual('../../app/constants.js');
  return {
    ...actual,
    OPENROUTER_API_KEY: 'test-key',
    PHISHING_DETECTION_ENABLED: true,
    // Sampling off, so only first sightings are checked unless a test says otherwise
    PHISHING_DETECTION_SAMPLE_RATE: 0,
    PHISHING_NEW_PROJECT_SAMPLE_RATE: 0,
    PHISHING_CONFIDENCE_THRESHOLD: 95,
    PHISHING_CUMULATIVE_THRESHOLD: 3,
  };
});

vi.mock('../NtfyService.js', () => ({
  NtfyService: {
    notifyPhishingReview: vi.fn(),
    notifyProjectDisabledForSecurity: vi.fn(),
  },
}));

function mockModelReply(content: string, finishReason = 'stop') {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({choices: [{message: {content}, finish_reason: finishReason}]}),
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const reply = (category: string, confidence: number) =>
  JSON.stringify({category, confidence, reason: 'asks for a password'});

describe('parsePhishingVerdict', () => {
  it('reads plain JSON', () => {
    expect(parsePhishingVerdict('{"category": "phishing", "confidence": 97, "reason": "x"}')).toEqual({
      category: 'phishing',
      confidence: 97,
      reason: 'x',
    });
  });

  it('reads JSON wrapped in a code fence or prose, and a confidence sent as a string', () => {
    expect(parsePhishingVerdict('Here you go:\n```json\n{"category": "Cold_Outreach", "confidence": "80"}\n```')).toEqual({
      category: 'cold_outreach',
      confidence: 80,
      reason: '',
    });
  });

  it('clamps the confidence to 0-100', () => {
    expect(parsePhishingVerdict('{"category": "phishing", "confidence": 140}')?.confidence).toBe(100);
  });

  it('returns null for a cut-off reply or an unknown category', () => {
    expect(parsePhishingVerdict('{"category": "phishing", "confid')).toBeNull();
    expect(parsePhishingVerdict('{"category": "spam", "confidence": 90}')).toBeNull();
    expect(parsePhishingVerdict('')).toBeNull();
  });
});

describe('contentFingerprint', () => {
  it('ignores numbers in the subject', () => {
    expect(contentFingerprint('Order 1234 confirmed', '')).toBe(contentFingerprint('Order 98 confirmed', ''));
  });

  it('changes when the same subject starts linking somewhere else', () => {
    expect(contentFingerprint('test', '<p>hi</p>')).not.toBe(
      contentFingerprint('test', '<a href="https://scam.example/login?id=1">Log in</a>'),
    );
  });

  it('ignores the path and query of links', () => {
    expect(contentFingerprint('Hi', '<a href="https://acme.com/a?x=1">a</a>')).toBe(
      contentFingerprint('Hi', '<a href="https://acme.com/b?x=2">b</a>'),
    );
  });
});

describe('SecurityService.checkEmailContent', () => {
  const day = 24 * 60 * 60 * 1000;
  let project: {id: string; name: string; createdAt: Date};

  const check = (subject = 'Reset your password', html = '<p>Click here</p>') =>
    SecurityService.checkEmailContent({
      project,
      fromEmail: 'hello@acme.com',
      recipientEmail: 'jane@example.com',
      templateSubject: subject,
      subject,
      html,
    });

  beforeEach(async () => {
    project = {id: crypto.randomUUID(), name: 'Acme', createdAt: new Date(Date.now() - day)};
    await redis.flushdb();
    vi.mocked(NtfyService.notifyPhishingReview).mockClear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('asks for a short reasoning effort and room for the answer', async () => {
    const fetchMock = mockModelReply(reply('legitimate', 5));

    await check();

    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.reasoning).toEqual({effort: 'low', exclude: true});
    expect(body.max_tokens).toBeGreaterThanOrEqual(1000);
  });

  it('checks the first email of each kind from a new project, not the repeats', async () => {
    const fetchMock = mockModelReply(reply('legitimate', 5));

    await check('Welcome');
    await check('Welcome');
    await check('Your receipt');

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('checks the switch from test emails to a spam run under the same subject', async () => {
    const fetchMock = mockModelReply(reply('legitimate', 5));
    for (let i = 0; i < 15; i++) {
      await check('test', '<p>test</p>');
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);

    mockModelReply(reply('phishing', 99));
    const result = await check('test', '<a href="https://refund-claim.example/form">Claim your refund</a>');

    expect(result.shouldDisable).toBe(true);
  });

  it('caps first-sighting checks per hour', async () => {
    const fetchMock = mockModelReply(reply('legitimate', 5));

    for (let i = 0; i < 40; i++) {
      await check(`Hello ${'x'.repeat(i)}`);
    }

    expect(fetchMock).toHaveBeenCalledTimes(30);
  });

  it('disables a new project on one high-confidence verdict, cold outreach included', async () => {
    mockModelReply(reply('cold_outreach', 98));

    const result = await check();

    expect(result.shouldDisable).toBe(true);
    expect(result.finding).toContain('cold_outreach');
  });

  it('asks a second time, thinking a little longer, before disabling', async () => {
    const fetchMock = mockModelReply(reply('phishing', 99));

    const result = await check();

    expect(result.shouldDisable).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).reasoning.effort).toBe('medium');
  });

  it('does not disable when the second opinion disagrees', async () => {
    const answers = [reply('phishing', 99), reply('legitimate', 90)];
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async () => ({
        ok: true,
        json: async () => ({choices: [{message: {content: answers.shift()}, finish_reason: 'stop'}]}),
      })),
    );

    const result = await check();

    expect(result.shouldDisable).toBe(false);
  });

  it('flags an established project for review instead of disabling it', async () => {
    project.createdAt = new Date(Date.now() - 60 * day);
    vi.spyOn(Math, 'random').mockReturnValue(-1); // always sampled
    mockModelReply(reply('phishing', 100));

    const first = await check('Reset your password');
    const second = await check('Your verification code');

    expect(first.shouldDisable).toBe(false);
    expect(second.shouldDisable).toBe(false);
    // One alert per window, not one per sampled email
    expect(NtfyService.notifyPhishingReview).toHaveBeenCalledTimes(1);
    vi.mocked(Math.random).mockRestore();
  });

  it('disables a new project after enough distinct flagged emails below the confidence threshold', async () => {
    mockModelReply(reply('phishing', 80));

    expect((await check('Subject one')).shouldDisable).toBe(false);
    expect((await check('Subject two')).shouldDisable).toBe(false);
    expect((await check('Subject three')).shouldDisable).toBe(true);
  });

  it('lets the email through when the reply has no usable verdict', async () => {
    mockModelReply('{"category": "phish', 'length');

    const result = await check();

    expect(result).toEqual({category: 'legitimate', confidence: 0, shouldDisable: false, finding: ''});
  });
});

describe('disableProjectForPhishing', () => {
  const prisma = getPrismaClient();

  it('tells a cold emailer the project sent cold email, not phishing', async () => {
    const {project} = await factories.createUserWithProject();
    const email = vi.spyOn(MembershipService, 'emailMembers').mockResolvedValue(undefined);

    await SecurityService.disableProjectForPhishing(project.id, 'cold_outreach', 'cold_outreach, 99%');

    const stored = await prisma.project.findUniqueOrThrow({where: {id: project.id}});
    expect(stored.disabledReason).toBe('COLD_OUTREACH');
    const element = email.mock.calls[0]![2] as {props: {reason: string}};
    expect(element.props.reason).toBe('cold_outreach');
  });

  it('keeps the phishing reason for phishing', async () => {
    const {project} = await factories.createUserWithProject();
    vi.spyOn(MembershipService, 'emailMembers').mockResolvedValue(undefined);

    await SecurityService.disableProjectForPhishing(project.id, 'phishing', 'phishing, 99%');

    const stored = await prisma.project.findUniqueOrThrow({where: {id: project.id}});
    expect(stored.disabledReason).toBe('PHISHING_DETECTED');
  });
});
