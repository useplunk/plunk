import {type FieldError, ValidationError} from '../exceptions/index.js';

/**
 * Parse an optional ISO date query parameter, recording a field error if it is
 * present but not a valid date.
 */
export function parseDateParam(raw: unknown, field: string, errors: FieldError[]): Date | undefined {
  if (raw === undefined || raw === '') return undefined;
  const date = new Date(String(raw));
  if (Number.isNaN(date.getTime())) {
    errors.push({field, message: `${field} must be an ISO date`, code: 'invalid_date', received: raw});
    return undefined;
  }
  return date;
}

/**
 * Parse optional `startDate` and `endDate` query parameters, throwing a
 * `ValidationError` if either is not a valid date.
 */
export function parseDateRangeParams(query: Record<string, unknown>): {startDate?: Date; endDate?: Date} {
  const errors: FieldError[] = [];
  const startDate = parseDateParam(query.startDate, 'startDate', errors);
  const endDate = parseDateParam(query.endDate, 'endDate', errors);

  if (errors.length > 0) {
    throw new ValidationError(errors);
  }

  return {startDate, endDate};
}
