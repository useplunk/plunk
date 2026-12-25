/**
 * An open or click rate, as a percentage of the emails sent. An email sent without tracking
 * cannot record either, so `untracked` ones are left out; counting them would read as nobody
 * opening them. Null when emails were sent and none was tracked: there is no rate, which is
 * not a rate of 0.
 */
export function engagementRate(count: number, {sent, untracked}: {sent: number; untracked: number}): number | null {
  if (sent === 0) return 0;
  return sent > untracked ? (count / (sent - untracked)) * 100 : null;
}
