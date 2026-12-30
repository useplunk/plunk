import type {Job} from 'bullmq';
import {beforeEach, describe, expect, it} from 'vitest';
import type {ContactImportJobData} from '../jobData.js';
import {factories, getPrismaClient} from '../../../../../test/helpers';
import {coerceCustomValue, importJob} from '../import-processor.js';

describe('contact import: the subscribed column', () => {
  let projectId: string;
  const prisma = getPrismaClient();

  beforeEach(async () => {
    const {project} = await factories.createUserWithProject();
    projectId = project.id;
  });

  async function importCsv(csv: string) {
    const job = {
      data: {projectId, csvData: Buffer.from(csv).toString('base64'), filename: 'contacts.csv'},
      updateProgress: async () => {},
    } as unknown as Job<ContactImportJobData>;
    await importJob.process(job);
  }

  const subscribedOf = async (email: string) =>
    (await prisma.contact.findFirstOrThrow({where: {projectId, email}})).subscribed;

  it('leaves existing contacts as they were when the CSV has no subscribed column', async () => {
    await factories.createContact({projectId, email: 'in@example.com', subscribed: true});
    await factories.createContact({projectId, email: 'out@example.com', subscribed: false});

    await importCsv('email,firstName\nin@example.com,Ada\nout@example.com,Grace\n');

    expect([await subscribedOf('in@example.com'), await subscribedOf('out@example.com')]).toEqual([true, false]);
  });

  it('creates new contacts as subscribed when the CSV has no subscribed column', async () => {
    await importCsv('email\nnew@example.com\n');

    expect(await subscribedOf('new@example.com')).toBe(true);
  });

  it.each([
    ['true', true],
    ['1', true],
    ['YES', true],
    ['false', false],
    ['0', false],
    ['no', false],
  ])('reads subscribed=%s as %s, for new and existing contacts', async (value, expected) => {
    await factories.createContact({projectId, email: 'existing@example.com', subscribed: !expected});

    await importCsv(`email,subscribed\nexisting@example.com,${value}\nnew@example.com,${value}\n`);

    expect([await subscribedOf('existing@example.com'), await subscribedOf('new@example.com')]).toEqual([
      expected,
      expected,
    ]);
  });

  it('leaves a contact alone when its subscribed cell is empty', async () => {
    await factories.createContact({projectId, email: 'out@example.com', subscribed: false});

    await importCsv('email,subscribed\nout@example.com,\n');

    expect(await subscribedOf('out@example.com')).toBe(false);
  });

  it('merges imported fields into existing data without touching subscription', async () => {
    const contact = await factories.createContact({
      projectId,
      email: 'merge@example.com',
      subscribed: false,
      data: {firstName: 'John', plan: 'pro'},
    });

    await importCsv('email,lastName,company\nmerge@example.com,Doe,Acme Inc\n');

    const updated = await prisma.contact.findUniqueOrThrow({where: {id: contact.id}});
    expect(updated.subscribed).toBe(false);
    expect(updated.data).toMatchObject({firstName: 'John', plan: 'pro', lastname: 'Doe', company: 'Acme Inc'});
  });
});

describe('coerceCustomValue', () => {
  describe('boolean coercion', () => {
    it.each(['true', 'TRUE', 'True', ' true ', 'yes', 'YES', 'Yes'])('coerces %j to true', value => {
      expect(coerceCustomValue(value)).toBe(true);
    });

    it.each(['false', 'FALSE', 'False', ' false ', 'no', 'NO', 'No'])('coerces %j to false', value => {
      expect(coerceCustomValue(value)).toBe(false);
    });
  });

  describe('number coercion', () => {
    it.each([
      ['42', 42],
      ['-7', -7],
      ['3.14', 3.14],
      [' 42 ', 42],
      ['0.5', 0.5],
      ['-0.25', -0.25],
      ['0', 0],
      ['1', 1],
      ['9007199254740991', Number.MAX_SAFE_INTEGER],
      ['-9007199254740991', Number.MIN_SAFE_INTEGER],
    ])('coerces %j to %j', (value, expected) => {
      expect(coerceCustomValue(value)).toBe(expected);
    });

    it.each([
      '01234',
      '+42',
      '.5',
      '42.',
      '1e10',
      'NaN',
      'Infinity',
      '1.2.3',
      '4-2',
      '9007199254740992',
      '9007199254740993',
      '-9007199254740992',
      '76561198012345678',
      ' 9007199254740993 ',
    ])('leaves %j as a string (preserves IDs / rejects loose formats)', value => {
      expect(coerceCustomValue(value)).toBe(value);
    });

    it('"1.0" is a number (does not match the boolean truthy set)', () => {
      expect(coerceCustomValue('1.0')).toBe(1);
    });
  });

  describe('passthrough', () => {
    it.each(['Alice', 'true!', 'yesno', 'maybe'])('leaves %j as a string', value => {
      expect(coerceCustomValue(value)).toBe(value);
    });

    it('leaves empty string as empty string', () => {
      expect(coerceCustomValue('')).toBe('');
    });
  });
});
