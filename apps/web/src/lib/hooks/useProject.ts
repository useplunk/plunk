import type {ProjectWithRole} from '@plunk/types';
import useSWR from 'swr';

export function useProjects() {
  return useSWR<ProjectWithRole[]>('/users/@me/projects', {shouldRetryOnError: false});
}

/** Whether the current user may create and change API keys in a project (owners and admins). */
export function useCanManageApiKeys(projectId: string | undefined): boolean {
  const {data: projects} = useProjects();
  const role = projects?.find(project => project.id === projectId)?.role;
  return role === 'OWNER' || role === 'ADMIN';
}
