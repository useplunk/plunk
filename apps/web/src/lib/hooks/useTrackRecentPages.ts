import {useRouter} from 'next/router';
import {useEffect} from 'react';

import {pathLabel} from '../navigation';
import {addRecentPage} from '../recentPages';

/** Long enough for a detail page to load its data and put the entity's name in the title. */
const TITLE_SETTLE_MS = 800;

/** Records every visited page for the command palette's "Recent" list. */
export function useTrackRecentPages() {
  const router = useRouter();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;

    const handleRouteChange = () => {
      clearTimeout(timer);
      const pathname = window.location.pathname;

      // Recorded right away under the route's own label, so a page left before it loads still counts
      const fallback = pathLabel(pathname);
      if (fallback) {
        addRecentPage({label: fallback, href: pathname});
      }

      timer = setTimeout(() => {
        const titleLabel = document.title.split(' | ')[0]?.trim();
        if (titleLabel && titleLabel !== 'Plunk' && titleLabel !== fallback) {
          addRecentPage({label: titleLabel, href: pathname});
        }
      }, TITLE_SETTLE_MS);
    };

    router.events.on('routeChangeComplete', handleRouteChange);
    return () => {
      clearTimeout(timer);
      router.events.off('routeChangeComplete', handleRouteChange);
    };
  }, [router.events]);
}
