import {useCallback} from 'react';

import {useStoredString} from './useStoredString';

export const ONBOARDING_PATHS = ['developer', 'marketing', 'workflows', 'agent'] as const;
export type OnboardingPath = (typeof ONBOARDING_PATHS)[number];

/**
 * Per-project record of the onboarding path the user chose.
 * Drives the persistent onboarding banner so navigation doesn't lose the thread.
 */
export function useOnboardingPath(projectId: string | undefined) {
  const [stored, store] = useStoredString(projectId && `plunk-onboarding-path-${projectId}`);
  const setPath = useCallback((next: OnboardingPath) => store(next), [store]);
  const clearPath = useCallback(() => store(null), [store]);

  return {path: ONBOARDING_PATHS.find(path => path === stored) ?? null, setPath, clearPath};
}
