import type {IpAllowlistEntry} from '@plunk/db';
import useSWR from 'swr';

export interface IpAllowlistSettings {
  enabled: boolean;
  entries: IpAllowlistEntry[];
}

export function useIpAllowlist(projectId: string | undefined) {
  const {data, error, isLoading, mutate} = useSWR<IpAllowlistSettings>(
    projectId ? `/ip-allowlist/project/${projectId}` : null,
    {
      revalidateOnFocus: false,
    },
  );

  return {
    settings: data,
    error,
    isLoading,
    mutate,
  };
}
