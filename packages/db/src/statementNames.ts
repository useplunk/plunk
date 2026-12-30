/**
 * Names the statements worth keeping prepared, so Postgres plans them once per connection. Only ones
 * that keep coming back, and no more than `limit`: the driver never drops a prepared statement, and an
 * `IN` list has a different text for every length.
 */
export function statementNames(limit: number): (query: {sql: string}) => string {
  const names = new Map<string, string>();
  const seen = new Map<string, number>();

  return ({sql}) => {
    const known = names.get(sql);
    // The driver takes an empty name as none
    if (known || names.size >= limit) return known ?? '';

    const count = (seen.get(sql) ?? 0) + 1;
    if (count < 5) {
      if (seen.size >= 1000) seen.clear();
      seen.set(sql, count);
      return '';
    }

    seen.delete(sql);
    const name = `plunk_${names.size}`;
    names.set(sql, name);
    return name;
  };
}
