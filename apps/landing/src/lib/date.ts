/** A `YYYY-MM-DD` date in words. Read as UTC, so the server and every visitor's browser print the same day. */
export function formatDate(iso: string, options: Intl.DateTimeFormatOptions): string {
  return new Date(iso).toLocaleDateString('en-US', {...options, timeZone: 'UTC'});
}
