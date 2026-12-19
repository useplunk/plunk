/**
 * Parse a positive integer from the query string, such as `page`, `pageSize` or `limit`.
 * A missing, zero or non-numeric value gives `default`; anything else is clamped between 1 and `max`,
 * because a negative number makes Prisma reject `skip` and page backwards on `take`.
 */
export function parseIntParam(raw: unknown, options: {default: number; max?: number}): number {
  const value = Number.parseInt(String(raw), 10) || options.default;
  return Math.min(Math.max(1, value), options.max ?? Number.POSITIVE_INFINITY);
}
