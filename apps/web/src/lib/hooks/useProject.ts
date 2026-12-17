import type {ProjectWithRole} from '@plunk/types';
import useSWR from 'swr';

export function useProjects() {
  return useSWR<ProjectWithRole[]>('/users/@me/projects', {shouldRetryOnError: false});
}

/** Whether the current user may change a project's settings, team and API keys (owners and admins). */
export function canManageProject(project: Pick<ProjectWithRole, 'role'>): boolean {
  return project.role === 'OWNER' || project.role === 'ADMIN';
}
