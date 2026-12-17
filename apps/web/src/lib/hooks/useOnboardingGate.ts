import {useRouter} from 'next/router';
import {useEffect} from 'react';

import {useActiveProject} from '../contexts/ActiveProjectProvider';
import {useOnboardingComplete} from './useOnboardingComplete';
import {useOnboardingStatus} from './useOnboardingStatus';

/**
 * Whether an onboarding page may show. A project that is past onboarding (finished, skipped, or
 * already sending) goes to the dashboard instead, and is remembered as such.
 */
export function useOnboardingGate(): boolean {
  const router = useRouter();
  const {activeProject} = useActiveProject();
  const {isComplete, markComplete} = useOnboardingComplete(activeProject?.id);
  const status = useOnboardingStatus();

  useEffect(() => {
    if (status !== 'skip') return;
    if (!isComplete) markComplete();
    void router.replace('/');
  }, [status, isComplete, markComplete, router]);

  return status === 'show';
}
