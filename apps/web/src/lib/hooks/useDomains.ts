import type {Domain} from '@plunk/db';
import {DomainSchemas} from '@plunk/shared';
import type {DomainAuthenticationResponse} from '@plunk/types';
import useSWR from 'swr';

import {network} from '../network';

export interface DomainVerificationStatus {
  domain: string;
  tokens: string[];
  status: string;
  verified: boolean;
}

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

export function useAddDomain() {
  const addDomain = async (projectId: string, domain: string) => {
    return network.fetch<Domain, typeof DomainSchemas.create>('POST', '/domains', {
      projectId,
      domain,
    });
  };

  return {addDomain};
}

export function useCheckDomainVerification() {
  const checkVerification = async (domainId: string) => {
    return network.fetch<DomainVerificationStatus>('GET', `/domains/${domainId}/verify`);
  };

  return {checkVerification};
}

export function useRemoveDomain() {
  const removeDomain = async (domainId: string) => {
    return network.fetch<{success: boolean}>('DELETE', `/domains/${domainId}`);
  };

  return {removeDomain};
}

export function useDomainAuthentication(projectId: string | undefined, enabled: boolean) {
  const {data, error} = useSWR<DomainAuthenticationResponse>(
    projectId && enabled ? `/domains/project/${projectId}/authentication` : null,
    {revalidateOnFocus: false},
  );

  return {authentication: data, error};
}
