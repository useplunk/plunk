import type {ProjectWithRole} from '@plunk/types';
import useSWR from 'swr';

export function useProjects() {
  return useSWR<ProjectWithRole[]>('/users/@me/projects', {shouldRetryOnError: false});
}
