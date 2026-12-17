import type {BillingInvoices} from '@plunk/types';
import useSWR from 'swr';

/**
 * Hook to fetch billing invoices from Stripe
 */
export function useBillingInvoices(projectId: string | undefined, hasSubscription: boolean) {
  const {data, error, mutate, isLoading} = useSWR<BillingInvoices>(
    projectId && hasSubscription ? `/users/@me/projects/${projectId}/billing-invoices` : null,
    {
      revalidateOnFocus: true,
      refreshInterval: 300000, // Refresh every 5 minutes
    },
  );

  return {
    invoicesData: data,
    error,
    isLoading,
    mutate,
  };
}
