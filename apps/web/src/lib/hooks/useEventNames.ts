import useSWR from 'swr';

const NO_EVENTS: string[] = [];

/** Every event name the project has tracked, Plunk's own `email.*`, `contact.*` and `segment.*` included. */
export function useEventNames() {
  const {data, mutate, isLoading} = useSWR<{eventNames: string[]}>('/events/names', {
    revalidateOnFocus: false,
  });

  return {eventNames: data?.eventNames ?? NO_EVENTS, mutate, isLoading};
}
