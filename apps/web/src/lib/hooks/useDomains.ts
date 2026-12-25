import type {Domain} from '@plunk/db';
import type {DomainAuthenticationResponse, DomainDnsResponse} from '@plunk/types';
import useSWR from 'swr';

export function useDomains(projectId: string | undefined) {
  const {data, error, mutate, isLoading} = useSWR<Domain[]>(projectId ? `/domains/project/${projectId}` : null, {
    // The API re-checks pending domains every 5 minutes; polling picks that up without a reload.
    refreshInterval: latest => (latest?.some(domain => !domain.verified) ? 30_000 : 0),
  });

  return {
    domains: data,
    error,
    isLoading,
    mutate,
  };
}

export function useDomainAuthentication(projectId: string | undefined, enabled: boolean) {
  const {data, error} = useSWR<DomainAuthenticationResponse>(
    projectId && enabled ? `/domains/project/${projectId}/authentication` : null,
    {revalidateOnFocus: false},
  );

  return {authentication: data, error};
}

/** Which of a domain's records are in DNS right now. SWR pauses the polling while the tab is hidden. */
export function useDomainDns(domainId: string | undefined, {every}: {every: number}) {
  const {data, error} = useSWR<DomainDnsResponse>(domainId ? `/domains/${domainId}/dns` : null, {
    refreshInterval: every,
  });

  return {dns: data, error};
}
