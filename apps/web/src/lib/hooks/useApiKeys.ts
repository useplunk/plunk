import type {ApiKeyList} from '@plunk/types';
import useSWR from 'swr';

/** A project's secret keys. Pass `undefined` as the status to hold the request back. */
export function useApiKeys(projectId: string, status: 'active' | 'revoked' | undefined = 'active') {
  const {data, mutate, isLoading} = useSWR<{data: ApiKeyList}>(
    status ? `/projects/${projectId}/api-keys?status=${status}` : null,
  );

  return {keys: data?.data.keys ?? [], counts: data?.data.counts, mutate, isLoading};
}
