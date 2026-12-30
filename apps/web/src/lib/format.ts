import dayjs from 'dayjs';
import relativeTimePlugin from 'dayjs/plugin/relativeTime';

dayjs.extend(relativeTimePlugin);

type DateInput = Date | string;

/**
 * Figures are always grouped the English way. The interface is in English and percentages use a
 * decimal point, so "1.234" for a count next to "1.2%" would be ambiguous.
 */
export function formatCount(n: number): string {
  return n.toLocaleString('en-US');
}

/** Compact for axes: 12.4k */
export function formatCompact(n: number): string {
  return new Intl.NumberFormat('en-US', {notation: 'compact', maximumFractionDigits: 1}).format(n);
}

export function formatPercent(n: number, digits = 1): string {
  return `${n.toFixed(digits)}%`;
}

/**
 * Percentages keep enough precision to be told apart: complaint rates live in the
 * hundredths of a percent, open rates do not need them. Null is a rate with nothing to
 * measure, such as opens on untracked emails.
 */
export function formatRate(n: number | null): string {
  if (n === null) return '—';
  const abs = Math.abs(n);
  return formatPercent(n, abs === 0 ? 0 : abs < 0.1 ? 3 : abs < 1 ? 2 : 1);
}

/** `count` with its noun: "1 contact", "1,204 contacts". */
export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${formatCount(count)} ${count === 1 ? singular : plural}`;
}

/** "5 minutes ago", "in 3 days"; "just now" within a minute either way. */
export function formatRelativeTime(date: DateInput): string {
  const then = dayjs(date);
  return Math.abs(dayjs().diff(then, 'second')) < 60 ? 'just now' : then.fromNow();
}

/** The exact moment behind a relative time, on a 24-hour clock. */
export function formatExactTime(date: DateInput): string {
  return dayjs(date).format('DD MMMM YYYY, HH:mm');
}

/** A calendar date in the reader's locale: "5 Mar 2026". */
export function formatDate(date: DateInput): string {
  return new Date(date).toLocaleDateString(undefined, {day: 'numeric', month: 'short', year: 'numeric'});
}

export function formatDateTime(date: DateInput): string {
  return new Date(date).toLocaleString(undefined, {dateStyle: 'medium', timeStyle: 'short'});
}

export function formatFullDateTime(date: DateInput): string {
  return new Date(date).toLocaleString(undefined, {dateStyle: 'full', timeStyle: 'short'});
}

export function formatUTCDateTime(date: DateInput): string {
  return new Date(date).toLocaleString(undefined, {dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC'});
}
