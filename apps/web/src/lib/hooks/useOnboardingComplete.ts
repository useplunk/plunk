import {useCallback} from 'react';

import {useStoredString} from './useStoredString';

/** Whether this project's onboarding was finished or dismissed. `null` until that is known. */
export function useOnboardingComplete(projectId: string | undefined) {
  const [stored, store] = useStoredString(projectId && `plunk-onboarded-${projectId}`);
  const markComplete = useCallback(() => store('true'), [store]);

  return {isComplete: stored === undefined ? null : stored === 'true', markComplete};
}
