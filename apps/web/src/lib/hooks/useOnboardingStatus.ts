import {useActiveProject} from '../contexts/ActiveProjectProvider';
import {useActivityStats} from './useDashboardStats';
import {useOnboardingComplete} from './useOnboardingComplete';

export type OnboardingStatus = 'loading' | 'show' | 'skip';

/**
 * Read-only onboarding status. "skip" means the user is already onboarded —
 * either they dismissed/finished explicitly, or their project has already
 * sent at least one email.
 */
export function useOnboardingStatus(): OnboardingStatus {
  const {activeProject} = useActiveProject();
  const {isComplete} = useOnboardingComplete(activeProject?.id);
  const {data: stats} = useActivityStats();

  if (isComplete) return 'skip';
  // A failed stats request stays here too: it says nothing about whether the project ever sent.
  if (isComplete === null || !stats) return 'loading';
  return stats.totalEmailsSent > 0 ? 'skip' : 'show';
}
