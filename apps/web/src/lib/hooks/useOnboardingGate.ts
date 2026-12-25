import {useRouter} from 'next/router';
import {useEffect, useState} from 'react';

import {useActiveProject} from '../contexts/ActiveProjectProvider';
import {useOnboardingComplete} from './useOnboardingComplete';
import {useOnboardingStatus} from './useOnboardingStatus';

/**
 * Whether an onboarding page may show. A project that is past onboarding (finished, skipped, or
 * already sending) goes to the dashboard instead, and is remembered as such. A page that is open
 * when the first email goes out stays, to show it arrive.
 */
export function useOnboardingGate(): boolean {
  const router = useRouter();
  const {activeProject} = useActiveProject();
  const {isComplete, markComplete} = useOnboardingComplete(activeProject?.id);
  const status = useOnboardingStatus();
  const [openedFor, setOpenedFor] = useState<string | null>(null);

  if (status === 'show' && activeProject && openedFor !== activeProject.id) setOpenedFor(activeProject.id);

  const sentWhileOpen = status === 'skip' && !isComplete && openedFor !== null && openedFor === activeProject?.id;
  const isPast = status === 'skip' && !sentWhileOpen;

  useEffect(() => {
    if (!isPast) return;
    if (!isComplete) markComplete();
    void router.replace('/');
  }, [isPast, isComplete, markComplete, router]);

  return status === 'show' || sentWhileOpen;
}
