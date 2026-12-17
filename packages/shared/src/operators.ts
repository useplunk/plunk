/**
 * The condition language shared by segment filters and workflow condition steps.
 *
 * Segments run as SQL (apps/api SegmentService); workflow conditions run in JS through
 * `matchesCondition` below. The SQL is the reference: `matchesCondition` decides what the
 * segment query decides for the same stored value, and the conformance test
 * (apps/api/src/services/__tests__/conditionConformance.test.ts) holds the two together.
 *
 * Rules, for a stored value `a` and the condition's value `e`:
 * - A missing or null `a` matches `notExists` and nothing else.
 * - equals: same JSON value and type (5 is not "5"). When `e` is a day ("2024-03-10", any time
 *   part ignored), a string `a` matches when it falls on that UTC day.
 * - notEquals: `a` exists and equals would not match. Against a day, only strings off that day.
 * - contains / notContains: only string values; numbers, booleans and arrays never match.
 * - greaterThan, lessThan, ...: only between values of the same type: numbers numerically,
 *   strings by code point (so ISO dates compare by time). "10" is not greater than 7, and
 *   booleans never match (a segment refuses them: the query engine cannot express it).
 * - The email column compares without case for equals, notEquals, contains and notContains.
 *
 * One name means two things: in a segment `event.<name>` asks whether the contact triggered
 * that event; in a workflow `event.<key>` reads the data of the event that started the run.
 */

export const COMPARISON_OPERATORS = [
  'equals',
  'notEquals',
  'contains',
  'notContains',
  'greaterThan',
  'lessThan',
  'greaterThanOrEqual',
  'lessThanOrEqual',
  'exists',
  'notExists',
] as const;

/** Date fields: relative to now */
export const AGE_OPERATORS = ['within', 'olderThan'] as const;

/** Event and email activity fields (segments only) */
export const ACTIVITY_OPERATORS = [
  'triggered',
  'triggeredWithin',
  'triggeredOlderThan',
  'notTriggered',
  'notTriggeredWithin',
] as const;

/** `segment.<id>` fields (segments only) */
export const MEMBERSHIP_OPERATORS = ['memberOfSegment', 'notMemberOfSegment'] as const;

export const SEGMENT_OPERATORS = [
  ...COMPARISON_OPERATORS,
  ...AGE_OPERATORS,
  ...ACTIVITY_OPERATORS,
  ...MEMBERSHIP_OPERATORS,
] as const;

export const WORKFLOW_CONDITION_OPERATORS = COMPARISON_OPERATORS;

/** Compare order: only numbers and strings have one */
export const ORDERING_OPERATORS = ['greaterThan', 'lessThan', 'greaterThanOrEqual', 'lessThanOrEqual'] as const;

export type ComparisonOperator = (typeof COMPARISON_OPERATORS)[number];
export type ConditionOperator = (typeof SEGMENT_OPERATORS)[number];

/** Operators that read no value from the filter */
export const VALUELESS_OPERATORS: readonly ConditionOperator[] = [
  'exists',
  'notExists',
  'triggered',
  'notTriggered',
  ...MEMBERSHIP_OPERATORS,
];

/** Operators whose value is an amount of `DURATION_UNITS` */
export const DURATION_OPERATORS: readonly ConditionOperator[] = [
  ...AGE_OPERATORS,
  'triggeredWithin',
  'triggeredOlderThan',
  'notTriggeredWithin',
];

export const DURATION_UNITS = ['minutes', 'hours', 'days'] as const;
export type DurationUnit = (typeof DURATION_UNITS)[number];

export interface SegmentFilter {
  field: string;
  operator: ConditionOperator;
  value?: any;
  unit?: DurationUnit;
}

export interface FilterGroup {
  filters: SegmentFilter[];
  conditions?: FilterCondition;
}

export interface FilterCondition {
  logic: 'AND' | 'OR';
  groups: FilterGroup[];
}

const UNIT_MS: Record<DurationUnit, number> = {
  minutes: 60 * 1000,
  hours: 60 * 60 * 1000,
  days: 24 * 60 * 60 * 1000,
};

export function durationToMs(amount: number, unit: DurationUnit): number {
  const perUnit = UNIT_MS[unit];
  if (perUnit === undefined) {
    throw new Error(`Unsupported time unit: ${String(unit)}`);
  }
  return amount * perUnit;
}

/**
 * The UTC day a "YYYY-MM-DD" value names (a time part is ignored), as bounds that compare
 * correctly against both date-only and ISO strings: start <= value < end. Null when the value
 * is not a date.
 */
export function dayRange(value: unknown): {start: string; end: string} | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}(T|$)/.test(value)) {
    return null;
  }

  const start = value.slice(0, 10);
  const next = new Date(`${start}T00:00:00.000Z`);
  if (isNaN(next.getTime())) {
    return null;
  }
  next.setUTCDate(next.getUTCDate() + 1);

  return {start, end: next.toISOString().slice(0, 10)};
}

/** Every filter in a condition tree, nested groups included */
export function conditionFilters<F extends {field: string}>(condition: ConditionTree<F> | null | undefined): F[] {
  const filters: F[] = [];
  if (!condition || !Array.isArray(condition.groups)) {
    return filters;
  }

  for (const group of condition.groups) {
    if (Array.isArray(group?.filters)) {
      filters.push(...group.filters);
    }
    filters.push(...conditionFilters(group?.conditions));
  }

  return filters;
}

interface ConditionTree<F> {
  groups: Array<{filters: F[]; conditions?: ConditionTree<F>}>;
}

/** Equality of JSON values, whatever the order of their keys */
export function jsonEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;

  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  return (
    aKeys.length === bKeys.length &&
    aKeys.every(key => key in b && jsonEqual((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]))
  );
}

function compare(a: unknown, e: unknown): number | null {
  if (typeof a === 'number' && typeof e === 'number') return a - e;
  if (typeof a === 'string' && typeof e === 'string') return a < e ? -1 : a > e ? 1 : 0;
  return null;
}

function equals(a: unknown, e: unknown, caseInsensitive: boolean): boolean {
  const day = dayRange(e);
  if (day) {
    return typeof a === 'string' && a >= day.start && a < day.end;
  }
  if (caseInsensitive && typeof a === 'string' && typeof e === 'string') {
    return a.toLowerCase() === e.toLowerCase();
  }
  return jsonEqual(a, e);
}

function contains(a: string, e: unknown, caseInsensitive: boolean): boolean {
  const needle = String(e);
  return caseInsensitive ? a.toLowerCase().includes(needle.toLowerCase()) : a.includes(needle);
}

/**
 * Whether a value matches a comparison, by the rules at the top of this file.
 * `caseInsensitive` is for the email column.
 */
export function matchesCondition(
  actual: unknown,
  operator: ComparisonOperator,
  expected: unknown,
  options: {caseInsensitive?: boolean} = {},
): boolean {
  const caseInsensitive = options.caseInsensitive ?? false;

  if (actual === undefined || actual === null) {
    return operator === 'notExists';
  }

  switch (operator) {
    case 'exists':
      return true;
    case 'notExists':
      return false;
    case 'equals':
      return equals(actual, expected, caseInsensitive);
    case 'notEquals':
      if (dayRange(expected) && typeof actual !== 'string') return false;
      return !equals(actual, expected, caseInsensitive);
    case 'contains':
      return typeof actual === 'string' && contains(actual, expected, caseInsensitive);
    case 'notContains':
      return typeof actual === 'string' && !contains(actual, expected, caseInsensitive);
    case 'greaterThan':
    case 'lessThan':
    case 'greaterThanOrEqual':
    case 'lessThanOrEqual': {
      const order = compare(actual, expected);
      if (order === null) return false;
      if (operator === 'greaterThan') return order > 0;
      if (operator === 'lessThan') return order < 0;
      if (operator === 'greaterThanOrEqual') return order >= 0;
      return order <= 0;
    }
    default:
      throw new Error(`Unknown operator: ${String(operator)}`);
  }
}
