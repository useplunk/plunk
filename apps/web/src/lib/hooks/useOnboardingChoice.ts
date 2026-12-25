import {useCallback} from 'react';

import {useStoredString} from './useStoredString';

/** `over` is for good; `dismissed` keeps a way back in the sidebar. */
export type OnboardingChoice = 'over' | 'dismissed';

const STORED: Record<OnboardingChoice, string> = {over: 'true', dismissed: 'dismissed'};

/**
 * What this browser remembers about a project's setup guide. `null` when nothing was decided yet,
 * `undefined` until that is known.
 */
export function useOnboardingChoice(projectId: string | undefined) {
  const [stored, store] = useStoredString(projectId && `plunk-onboarded-${projectId}`);
  const choose = useCallback((choice: OnboardingChoice | null) => store(choice && STORED[choice]), [store]);

  const choice =
    stored === undefined
      ? undefined
      : stored === STORED.over
        ? 'over'
        : stored === STORED.dismissed
          ? 'dismissed'
          : null;
  return {choice, choose};
}
