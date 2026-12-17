import type {BillingConsumption} from '@plunk/types';
import useSWR from 'swr';

/**
 * Hook to fetch current month billing consumption from Stripe
 */
export function useBillingConsumption(projectId: string | undefined, hasSubscription: boolean) {
  const {data, error, mutate, isLoading} = useSWR<BillingConsumption>(
    projectId && hasSubscription ? `/users/@me/projects/${projectId}/billing-consumption` : null,
    {
      revalidateOnFocus: false,
      refreshInterval: 60000, // Refresh every minute
    },
  );

  return {
    consumptionData: data,
    error,
    isLoading,
    mutate,
  };
}
