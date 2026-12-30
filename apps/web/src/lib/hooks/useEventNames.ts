import useSWR from 'swr';

const NO_EVENTS: string[] = [];

/** Every event name the project has tracked, Plunk's own `email.*`, `contact.*` and `segment.*` included. */
export function useEventNames({enabled = true, poll = false}: {enabled?: boolean; poll?: boolean} = {}) {
  const {data, mutate, isLoading} = useSWR<{eventNames: string[]}>(enabled ? '/events/names' : null, {
    refreshInterval: poll ? 30_000 : 0,
    revalidateOnFocus: false,
  });

  return {eventNames: data?.eventNames ?? NO_EVENTS, mutate, isLoading};
}
