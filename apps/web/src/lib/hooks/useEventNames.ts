import useSWR from 'swr';

const NO_EVENTS: string[] = [];

/** Every event name the project has tracked, Plunk's own `email.*`, `contact.*` and `segment.*` included. */
export function useEventNames({enabled = true}: {enabled?: boolean} = {}) {
  const {data, mutate, isLoading} = useSWR<{eventNames: string[]}>(enabled ? '/events/names' : null, {
    revalidateOnFocus: false,
  });

  return {eventNames: data?.eventNames ?? NO_EVENTS, mutate, isLoading};
}
