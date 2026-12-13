import type {MemberWithEmail} from '@plunk/types';
import useSWR from 'swr';

const NO_MEMBERS: MemberWithEmail[] = [];

export function useProjectMembers(projectId: string | undefined) {
  const {data, mutate, isLoading} = useSWR<{data: MemberWithEmail[]}>(
    projectId ? `/projects/${projectId}/members` : null,
    {revalidateOnFocus: false},
  );

  return {members: data?.data ?? NO_MEMBERS, mutate, isLoading};
}
