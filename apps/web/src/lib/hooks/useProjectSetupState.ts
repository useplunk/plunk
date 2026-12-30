import type {ProjectSetupState} from '@plunk/types';
import useSWR from 'swr';

/** How far the project has come, for the onboarding steps. `poll` keeps it current while they show. */
export function useProjectSetupState(projectId: string | undefined, {poll = false}: {poll?: boolean} = {}) {
  const {data, mutate} = useSWR<{data: ProjectSetupState}>(projectId ? `/projects/${projectId}/setup-state` : null, {
    refreshInterval: poll ? 5_000 : 0,
  });

  return {setupState: data?.data, refresh: mutate};
}
