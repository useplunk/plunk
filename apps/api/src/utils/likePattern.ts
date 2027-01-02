/**
 * Escapes a value for Prisma's text filters, so that `_`, `%` and `\` match themselves.
 *
 * Prisma runs `contains`, `string_contains` and an insensitive `equals` as LIKE/ILIKE and passes
 * the value through unescaped, so `_` would match any character and `%` any text.
 */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}
