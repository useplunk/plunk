import {
  ACTIVITY_OPERATORS,
  AGE_OPERATORS,
  COMPARISON_OPERATORS,
  DURATION_OPERATORS,
  DURATION_UNITS,
  type DurationUnit,
  MEMBERSHIP_OPERATORS,
  ORDERING_OPERATORS,
  VALUELESS_OPERATORS,
} from '@plunk/shared';
import type {ContactFieldType, SegmentFilterOperator} from '@plunk/types';

/** What a condition can be about: a contact field, or (in segments) an event or another segment. */
export type ConditionFieldType = ContactFieldType | 'event' | 'segment';

const OPERATOR_TEXT: Record<SegmentFilterOperator, {label: string; description: string}> = {
  equals: {label: 'Equals', description: 'Exact match'},
  notEquals: {label: 'Not equals', description: 'Anything other than this value'},
  contains: {label: 'Contains', description: 'Value includes this text'},
  notContains: {label: 'Does not contain', description: 'Value does not include this text'},
  greaterThan: {label: 'Greater than', description: 'Value is higher than'},
  lessThan: {label: 'Less than', description: 'Value is lower than'},
  greaterThanOrEqual: {label: 'Greater than or equal', description: 'Value is at least'},
  lessThanOrEqual: {label: 'Less than or equal', description: 'Value is at most'},
  exists: {label: 'Has a value', description: 'Field is set to anything'},
  notExists: {label: 'Has no value', description: 'Field is empty or unset'},
  within: {label: 'Less than X ago', description: 'Date is within the last X days/hours'},
  olderThan: {label: 'More than X ago', description: 'Date is older than X days/hours'},
  triggered: {label: 'Ever occurred', description: 'This event has happened at least once'},
  triggeredWithin: {label: 'Occurred within', description: 'Happened at least once in the last X days/hours'},
  triggeredOlderThan: {
    label: 'Occurred, but not recently',
    description: 'Has happened before, but not in the last X days/hours',
  },
  notTriggered: {label: 'Never occurred', description: 'This event has never happened'},
  notTriggeredWithin: {
    label: 'Not occurred within',
    description: 'Has not happened in the last X days/hours — includes contacts who never triggered this',
  },
  memberOfSegment: {label: 'Is member of', description: 'Contact is currently in this segment'},
  notMemberOfSegment: {label: 'Is not member of', description: 'Contact is not in this segment'},
};

const TEXT_ONLY: readonly SegmentFilterOperator[] = ['contains', 'notContains'];
const ORDERING: readonly SegmentFilterOperator[] = ORDERING_OPERATORS;

const BY_TYPE: Record<ConditionFieldType, readonly SegmentFilterOperator[]> = {
  string: COMPARISON_OPERATORS.filter(operator => !ORDERING.includes(operator)),
  number: [...COMPARISON_OPERATORS.filter(operator => !TEXT_ONLY.includes(operator)), ...AGE_OPERATORS],
  boolean: COMPARISON_OPERATORS.filter(operator => !ORDERING.includes(operator) && !TEXT_ONLY.includes(operator)),
  date: [...COMPARISON_OPERATORS.filter(operator => !TEXT_ONLY.includes(operator)), ...AGE_OPERATORS],
  event: ACTIVITY_OPERATORS,
  segment: MEMBERSHIP_OPERATORS,
};

export interface OperatorOption {
  value: SegmentFilterOperator;
  label: string;
  description: string;
}

/** The operators that make sense for a field, with the first one as the default for a new condition. */
export function operatorsFor(
  type: ConditionFieldType,
  /** The operators the place it is used in supports. */
  supported?: readonly SegmentFilterOperator[],
): OperatorOption[] {
  return BY_TYPE[type]
    .filter(operator => !supported || supported.includes(operator))
    .map(value => ({value, ...OPERATOR_TEXT[value]}));
}

export const operatorNeedsValue = (operator: SegmentFilterOperator) => !VALUELESS_OPERATORS.includes(operator);

/** Whether an operator's value is an amount of time. */
export const operatorNeedsUnit = (operator: SegmentFilterOperator) => DURATION_OPERATORS.includes(operator);

export const DURATION_UNIT_OPTIONS: {value: DurationUnit; label: string}[] = DURATION_UNITS.map(value => ({
  value,
  label: value[0]!.toUpperCase() + value.slice(1),
}));
