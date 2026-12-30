import {Readable} from 'node:stream';

import {DeleteObjectCommand, GetObjectCommand, S3Client} from '@aws-sdk/client-s3';
import {beforeEach, describe, expect, it, vi} from 'vitest';

import {factories, getPrismaClient} from '../../../../../test/helpers';
import {BillingLimitService} from '../BillingLimitService';
import {EmailService} from '../EmailService';
import {EventService} from '../EventService';
import {MeterService} from '../MeterService';
import {type SesInbound, SesEventService} from '../SesEventService';

const HTML = '<p>Hi <strong>there</strong></p>';

function rawEmail({attachmentBytes = 0} = {}): string {
  const lines = [
    'From: Ada <ada@example.test>',
    'To: hello@acme.test',
    'Subject: Hello',
    'MIME-Version: 1.0',
    'Content-Type: multipart/mixed; boundary="mix"',
    '',
    '--mix',
    'Content-Type: multipart/alternative; boundary="alt"',
    '',
    '--alt',
    'Content-Type: text/plain; charset=utf-8',
    '',
    'Hi there',
    '--alt',
    'Content-Type: text/html; charset=utf-8',
    '',
    `${HTML}<script>alert(1)</script>`,
    '--alt--',
  ];
  if (attachmentBytes > 0) {
    lines.push(
      '--mix',
      'Content-Type: application/pdf; name="report.pdf"',
      'Content-Transfer-Encoding: base64',
      'Content-Disposition: attachment; filename="report.pdf"',
      '',
      Buffer.alloc(attachmentBytes, 7).toString('base64').replace(/.{76}/g, '$&\r\n'),
    );
  }
  return [...lines, '--mix--', ''].join('\r\n');
}

describe('SesEventService.receive', () => {
  const prisma = getPrismaClient();
  let projectId: string;
  let send: ReturnType<typeof vi.spyOn>;
  /** What the S3 bucket answers a read with */
  let object: () => Readable;

  const notification = (action: NonNullable<SesInbound['receipt']>['action'], content?: string): SesInbound => ({
    content,
    mail: {
      source: 'ada@example.test',
      messageId: 'ses-inbound-1',
      timestamp: '2026-12-30T10:00:00.000Z',
      commonHeaders: {from: ['Ada <ada@example.test>'], subject: 'Hello'},
    },
    receipt: {recipients: ['hello@acme.test'], action},
  });
  const viaS3 = () => notification({type: 'S3', bucketName: 'inbound-mail', objectKey: 'mail/abc'});

  const received = () => prisma.email.findMany({where: {projectId, sourceType: 'INBOUND'}, include: {events: true}});
  const deletes = () => send.mock.calls.filter(([command]: unknown[]) => command instanceof DeleteObjectCommand);

  beforeEach(async () => {
    const {project} = await factories.createUserWithProject();
    projectId = project.id;
    await factories.createDomain({projectId, domain: 'acme.test'});

    object = () => Readable.from([Buffer.from(rawEmail())]);
    send = vi.spyOn(S3Client.prototype, 'send').mockImplementation((async (command: unknown) =>
      command instanceof GetObjectCommand ? {Body: object()} : {}) as never);
  });

  it('records an email whose content came through SNS, without touching S3', async () => {
    await SesEventService.receive(notification({type: 'SNS', encoding: 'UTF-8'}, rawEmail()));

    const [email] = await received();
    expect(email?.body.trim()).toBe(HTML);
    expect(email?.events[0]?.data).toMatchObject({hasContent: true, from: 'ada@example.test'});
    expect(send).not.toHaveBeenCalled();
  });

  it('reads base64 content from SNS', async () => {
    const content = Buffer.from(rawEmail()).toString('base64');
    await SesEventService.receive(notification({type: 'SNS', encoding: 'BASE64'}, content));

    expect((await received())[0]?.body.trim()).toBe(HTML);
  });

  it('records an email SES delivered to S3, then deletes the original', async () => {
    await SesEventService.receive(viaS3());

    const [email] = await received();
    expect(email?.body.trim()).toBe(HTML);
    expect(email?.events[0]?.data).toMatchObject({hasContent: true, subject: 'Hello'});
    expect(send.mock.calls[0]?.[0].input).toEqual({Bucket: 'inbound-mail', Key: 'mail/abc'});
    expect(deletes()).toHaveLength(1);
  });

  it('stores an attachment, and lists it in the event with its address', async () => {
    object = () => Readable.from([Buffer.from(rawEmail({attachmentBytes: 3000}))]);

    await SesEventService.receive(viaS3());

    const [email] = await received();
    expect(email?.events[0]?.data).toMatchObject({
      emailId: email?.id,
      attachments: [
        {
          filename: 'report.pdf',
          contentType: 'application/pdf',
          size: 3000,
          contentId: null,
          url: expect.stringMatching(new RegExp(`/emails/${email?.id}/attachments/0$`)),
        },
      ],
    });
    const file = await EmailService.getAttachment(projectId, email!.id, 0);
    expect(Buffer.from(file.content, 'base64').equals(Buffer.alloc(3000, 7))).toBe(true);
    await expect(EmailService.getAttachment(projectId, email!.id, 1)).rejects.toThrow('not found');
    await expect(EmailService.getAttachment('another-project', email!.id, 0)).rejects.toThrow('not found');
  });

  it.each([
    ['one without attachments', 0, 1],
    ['two with an attachment', 3000, 2],
    ['one when the attachment was too large to store', 25 * 1024 * 1024, 1],
  ])('counts a received email as %s', async (_name, attachmentBytes, units) => {
    object = () => Readable.from([Buffer.from(rawEmail({attachmentBytes}))]);
    const charge = vi.spyOn(MeterService, 'recordDelivered');

    await SesEventService.receive(viaS3());

    expect(charge).toHaveBeenCalledWith(expect.objectContaining({units}));
    expect(await BillingLimitService.getUsage(projectId, 'INBOUND')).toBe(units);
    expect(await BillingLimitService.getTotalUsage(projectId)).toBe(units);
  });

  it('lists an attachment over the limit without storing it, and keeps the body', async () => {
    object = () => Readable.from([Buffer.from(rawEmail({attachmentBytes: 25 * 1024 * 1024}))]);

    await SesEventService.receive(viaS3());

    const [email] = await received();
    expect(email?.body.trim()).toBe(HTML);
    expect(email?.attachments).toBeNull();
    expect(email?.events[0]?.data).toMatchObject({
      attachments: [{filename: 'report.pdf', size: 25 * 1024 * 1024, url: null}],
    });
  });

  it('does not store the files of an email with a virus', async () => {
    object = () => Readable.from([Buffer.from(rawEmail({attachmentBytes: 3000}))]);
    const inbound = viaS3();
    inbound.receipt!.virusVerdict = {status: 'FAIL'};

    await SesEventService.receive(inbound);

    const [email] = await received();
    expect(email?.attachments).toBeNull();
    expect(email?.events[0]?.data).toMatchObject({virusVerdict: 'FAIL', attachments: [{url: null}]});
  });

  it('records nothing and keeps the original when S3 cannot be read, so the job retries', async () => {
    object = () => {
      throw new Error('AccessDenied');
    };

    await expect(SesEventService.receive(viaS3())).rejects.toThrow('AccessDenied');

    expect(await received()).toHaveLength(0);
    expect(deletes()).toHaveLength(0);
  });

  it('fails when the download breaks off halfway', async () => {
    object = () =>
      Readable.from(
        (async function* () {
          yield Buffer.from(rawEmail().slice(0, 200));
          throw new Error('socket hang up');
        })(),
      );

    await expect(SesEventService.receive(viaS3())).rejects.toThrow('socket hang up');
    expect(await received()).toHaveLength(0);
  });

  it('records and charges an email once when it is processed twice', async () => {
    const charge = vi.spyOn(MeterService, 'recordDelivered');

    await SesEventService.receive(viaS3());
    await SesEventService.receive(viaS3());

    const emails = await received();
    expect(emails).toHaveLength(1);
    expect(emails[0]?.events).toHaveLength(1);
    expect(charge).toHaveBeenCalledTimes(1);
  });

  it('finishes an attempt that stopped before the event', async () => {
    const charge = vi.spyOn(MeterService, 'recordDelivered');
    vi.spyOn(EventService, 'trackEvent').mockRejectedValueOnce(new Error('connection lost'));

    await expect(SesEventService.receive(viaS3())).rejects.toThrow('connection lost');
    expect(deletes()).toHaveLength(0);
    await SesEventService.receive(viaS3());

    const emails = await received();
    expect(emails).toHaveLength(1);
    expect(emails[0]?.events).toHaveLength(1);
    expect(charge).toHaveBeenCalledTimes(1);
  });

  it('gives every project and recipient its own row', async () => {
    const {project: other} = await factories.createUserWithProject();
    await factories.createDomain({projectId: other.id, domain: 'acme.test'});
    const inbound = viaS3();
    inbound.receipt!.recipients = ['hello@acme.test', 'sales@acme.test'];

    await SesEventService.receive(inbound);

    expect(await received()).toHaveLength(2);
    expect(await prisma.email.count({where: {projectId: other.id, sourceType: 'INBOUND'}})).toBe(2);
  });
});
