import type {Contact} from '@plunk/db';
import type {ActivityStats, CursorPaginatedResponse} from '@plunk/types';
import useSWR from 'swr';

/** Email totals for the last 30 days. */
export function useActivityStats() {
  return useSWR<ActivityStats>('/activity/stats');
}

/** The home page's figures. They are undefined until loaded, and stay so when a request fails. */
export function useDashboardStats() {
  const activity = useActivityStats();
  // Only the total is needed.
  const contacts = useSWR<CursorPaginatedResponse<Contact>>('/contacts?limit=1');

  return {
    totalContacts: contacts.data?.total,
    totalEmailsSent: activity.data?.totalEmailsSent,
    openRate: activity.data?.openRate,
    isLoading: activity.isLoading || contacts.isLoading,
  };
}
