import type {Contact} from '@plunk/db';
import type {ActivityEmailStats, CursorPaginatedResponse} from '@plunk/types';
import useSWR from 'swr';

/** The home page's figures. They are undefined until loaded, and stay so when a request fails. */
export function useDashboardStats() {
  // The last 30 days
  const emails = useSWR<ActivityEmailStats>('/activity/stats?emailsOnly=true');
  // Only the total is needed.
  const contacts = useSWR<CursorPaginatedResponse<Contact>>('/contacts?limit=1');

  return {
    totalContacts: contacts.data?.total,
    contactsLoading: contacts.isLoading,
    totalEmailsSent: emails.data?.totalEmailsSent,
    openRate: emails.data?.openRate,
    emailsLoading: emails.isLoading,
  };
}
