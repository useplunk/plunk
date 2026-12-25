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

/** Where a domain's DNS is managed. Nothing until that is known, or when it can't be told. */
export function useDomainDns(domainId: string, enabled: boolean) {
  const {data} = useSWR<DomainDnsResponse>(enabled ? `/domains/${domainId}/dns` : null, {revalidateOnFocus: false});

  return {provider: data?.provider ?? null};
}
