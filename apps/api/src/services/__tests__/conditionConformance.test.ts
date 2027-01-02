import {type ComparisonOperator, COMPARISON_OPERATORS, matchesCondition, ORDERING_OPERATORS} from '@plunk/shared';
import {beforeEach, describe, expect, it} from 'vitest';

import {factories, getPrismaClient} from '../../../../../test/helpers';
import {SegmentService} from '../SegmentService';

/**
 * Segments (SQL) and workflow conditions (`matchesCondition`) must decide the same for the same
 * stored value. Every stored value below is checked against every operator and value, through
 * both, so a rule changed on one side fails here until the other side follows.
 */

const STORED: Array<[label: string, value: unknown]> = [
  ['missing', undefined],
  ['JSON null', null],
  ['"premium"', 'premium'],
  ['"Premium"', 'Premium'],
  ['""', ''],
  ['"10"', '10'],
  ['"5"', '5'],
  ['10', 10],
  ['5', 5],
  ['0', 0],
  ['true', true],
  ['false', false],
  ['"2024-03-10"', '2024-03-10'],
  ['"2024-03-10T12:00Z"', '2024-03-10T12:00:00.000Z'],
  ['"2024-03-11T12:00Z"', '2024-03-11T12:00:00.000Z'],
  ['array', ['premium', 'x']],
  ['"a_b"', 'a_b'],
  ['"axb"', 'axb'],
  ['"50%"', '50%'],
  ['"a\\b"', 'a\\b'],
];

const EXPECTED: unknown[] = [
  'premium',
  'PREMIUM',
  'rem',
  '1',
  10,
  '10',
  7,
  '7',
  5,
  true,
  false,
  '2024-03-10',
  '2024-03-11',
  // LIKE's special characters
  'a_b',
  '%',
  '\\',
];

const CASES = COMPARISON_OPERATORS.flatMap(operator =>
  operator === 'exists' || operator === 'notExists'
    ? [{operator, expected: undefined}]
    : EXPECTED.map(expected => ({operator, expected})),
);

describe('condition conformance: segment SQL and workflow conditions', () => {
  let projectId: string;
  const labelById = new Map<string, string>();

  // The database is emptied after every test, so each test seeds its own contacts
  beforeEach(async () => {
    labelById.clear();
    const {project} = await factories.createUserWithProject();
    projectId = project.id;

    for (const [label, value] of STORED) {
      const contact = await factories.createContact({
        projectId,
        email: `${label.replace(/\W/g, '') || 'x'}-${labelById.size}@Example.com`,
        data: value === undefined ? {other: 1} : {field: value as never},
      });
      labelById.set(contact.id, label);
    }
  });

  async function segmentMatches(field: string, operator: ComparisonOperator, expected: unknown): Promise<Set<string>> {
    const where = await SegmentService.buildFilterCondition(projectId, {field, operator, value: expected});
    const rows = await getPrismaClient().contact.findMany({where: {projectId, ...where}, select: {id: true}});
    return new Set(rows.map(row => labelById.get(row.id)!));
  }

  it.each(CASES)('data field: $operator $expected', async ({operator, expected}) => {
    if ((ORDERING_OPERATORS as readonly string[]).includes(operator) && typeof expected === 'boolean') {
      // No order on booleans: a segment refuses the filter, a workflow never matches it
      await expect(segmentMatches('data.field', operator, expected)).rejects.toMatchObject({code: 400});
      expect(STORED.some(([, value]) => matchesCondition(value, operator, expected))).toBe(false);
      return;
    }

    const sql = await segmentMatches('data.field', operator, expected);

    for (const [label, value] of STORED) {
      expect({label, matches: matchesCondition(value, operator, expected)}).toEqual({label, matches: sql.has(label)});
    }
  });

  it.each([
    ['equals', 'PREMIUM-2@EXAMPLE.COM'],
    ['notEquals', 'premium-2@example.com'],
    ['contains', '@EXAMPLE'],
    ['notContains', 'PREMIUM'],
    ['contains', 'A_B'],
    ['notContains', 'A_B'],
  ] as const)('email column (no case): %s %s', async (operator, expected) => {
    const sql = await segmentMatches('email', operator, expected);
    const contacts = await getPrismaClient().contact.findMany({where: {projectId}, select: {id: true, email: true}});

    for (const contact of contacts) {
      const label = labelById.get(contact.id)!;
      expect({label, matches: matchesCondition(contact.email, operator, expected, {caseInsensitive: true})}).toEqual({
        label,
        matches: sql.has(label),
      });
    }
  });
});
