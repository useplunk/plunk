import {EmailStatus} from '@plunk/db';
import {describe, expect, it} from 'vitest';

import {isAutomaticOpen, nextStatus} from '../SesEventService';

/**
 * SES publishes its events through SNS, which does not order them, so SesEventService sees an
 * arbitrary sequence. The ordinary way a complaint happens -- open the mail, then report it --
 * often arrives in the harmful order, and must not leave the email reading OPENED
 * with `complainedAt` set.
 *
 * The campaign complaint and bounce lists select on `status`, so these cases are the thing
 * holding those lists level with the figures above them. See CampaignService.listRecipients.
 */
describe('nextStatus', () => {
  it('leaves a complaint alone when a stray open arrives afterwards', () => {
    expect(nextStatus(EmailStatus.COMPLAINED, EmailStatus.OPENED)).toBeUndefined();
    expect(nextStatus(EmailStatus.COMPLAINED, EmailStatus.CLICKED)).toBeUndefined();
    expect(nextStatus(EmailStatus.COMPLAINED, EmailStatus.DELIVERED)).toBeUndefined();
  });

  it('leaves a bounce alone when a stray open arrives afterwards', () => {
    expect(nextStatus(EmailStatus.BOUNCED, EmailStatus.OPENED)).toBeUndefined();
    expect(nextStatus(EmailStatus.BOUNCED, EmailStatus.DELIVERED)).toBeUndefined();
  });

  it('lets a complaint outrank a bounce, but not the other way round', () => {
    expect(nextStatus(EmailStatus.BOUNCED, EmailStatus.COMPLAINED)).toBe(EmailStatus.COMPLAINED);
    expect(nextStatus(EmailStatus.COMPLAINED, EmailStatus.BOUNCED)).toBeUndefined();
  });

  it('still advances a row through the ordinary engagement sequence', () => {
    expect(nextStatus(EmailStatus.SENT, EmailStatus.DELIVERED)).toBe(EmailStatus.DELIVERED);
    expect(nextStatus(EmailStatus.DELIVERED, EmailStatus.OPENED)).toBe(EmailStatus.OPENED);
    expect(nextStatus(EmailStatus.OPENED, EmailStatus.CLICKED)).toBe(EmailStatus.CLICKED);
    expect(nextStatus(EmailStatus.CLICKED, EmailStatus.BOUNCED)).toBe(EmailStatus.BOUNCED);
  });

  /**
   * A second open must still be written: `status` is unchanged, but the caller applies it
   * alongside the open counter, and returning undefined for an equal rank would be
   * indistinguishable from a downgrade at the call site.
   */
  it('accepts a repeat of the status already held', () => {
    expect(nextStatus(EmailStatus.OPENED, EmailStatus.OPENED)).toBe(EmailStatus.OPENED);
  });

  it('lets any real outcome supersede a row that has heard nothing back', () => {
    expect(nextStatus(EmailStatus.PENDING, EmailStatus.DELIVERED)).toBe(EmailStatus.DELIVERED);
    expect(nextStatus(EmailStatus.SENDING, EmailStatus.BOUNCED)).toBe(EmailStatus.BOUNCED);
    expect(nextStatus(EmailStatus.FAILED, EmailStatus.COMPLAINED)).toBe(EmailStatus.COMPLAINED);
  });

  it('changes nothing when the event carries no status', () => {
    expect(nextStatus(EmailStatus.OPENED, undefined)).toBeUndefined();
  });
});

/**
 * SES marks each Open with `isBotEvent`. Only an exact "Likely" leaves an open out: anything SES
 * does not mark that way counts.
 */
describe('isAutomaticOpen', () => {
  it('leaves out an open SES marks as likely automated', () => {
    expect(isAutomaticOpen({isBotEvent: 'Likely'})).toBe(true);
  });

  it('counts an open SES marks as made by a person', () => {
    expect(isAutomaticOpen({isBotEvent: 'Unlikely'})).toBe(false);
  });

  it('counts an open without the mark, or with one it does not recognise', () => {
    expect(isAutomaticOpen(undefined)).toBe(false);
    expect(isAutomaticOpen(null)).toBe(false);
    expect(isAutomaticOpen({})).toBe(false);
    for (const isBotEvent of ['likely', 'Unknown', true, null]) {
      expect(isAutomaticOpen({isBotEvent})).toBe(false);
    }
  });
});
