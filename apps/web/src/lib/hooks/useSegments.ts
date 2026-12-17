import type {Segment} from '@plunk/db';
import useSWR from 'swr';

export function useSegments({enabled = true}: {enabled?: boolean} = {}) {
  return useSWR<Segment[]>(enabled ? '/segments' : null, {revalidateOnFocus: false});
}
