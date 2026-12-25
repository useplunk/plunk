import {isReservedEvent} from '@plunk/shared';
import dayjs from 'dayjs';
import {useRouter} from 'next/router';
import {useEffect, useState} from 'react';

import {useActiveProject} from '../../lib/contexts/ActiveProjectProvider';
import {useConnectedApp} from '../../lib/hooks/useConnectedApp';
import {useEventNames} from '../../lib/hooks/useEventNames';
import {useOnboardingChoice} from '../../lib/hooks/useOnboardingChoice';
import {useOnboardingPath} from '../../lib/hooks/useOnboardingPath';
import {useProjectSetupState} from '../../lib/hooks/useProjectSetupState';

import {guideSteps} from './paths';

/** How long the guide goes on after the first send, so a project that has been running for longer never sees it. */
const NEW_PROJECT_DAYS = 30;

/** `none` is a project that needs no guide: it already sends, or someone closed the finished one. */
export type OnboardingPhase = 'loading' | 'active' | 'finished' | 'dismissed' | 'none';

/** Where the active project is in its setup: the steps of the chosen path, or the two every project needs. */
export function useOnboarding() {
  const {activeProject} = useActiveProject();
  const {path: chosenPath} = useOnboardingPath(activeProject?.id);
  const {choice, choose} = useOnboardingChoice(activeProject?.id);

  const needsState = choice === null || choice === 'dismissed';
  const connection = useConnectedApp(needsState && chosenPath === 'agent' ? activeProject?.id : undefined, {
    poll: choice === null,
  });
  const path = chosenPath === 'agent' && connection.url === null ? null : chosenPath;
  const {setupState} = useProjectSetupState(needsState ? activeProject?.id : undefined, {poll: choice === null});
  const {eventNames} = useEventNames({enabled: needsState && path === 'workflows', poll: choice === null});

  const hasTrackedEvent = eventNames.some(name => !isReservedEvent(name));
  const hasConnectedApp = connection.app !== undefined;
  const steps = setupState ? guideSteps(path, {...setupState, hasTrackedEvent, hasConnectedApp}) : [];

  let phase: OnboardingPhase;
  if (choice === 'over') {
    phase = 'none';
  } else if (!activeProject || choice === undefined || !setupState || connection.isLoading) {
    phase = 'loading';
  } else {
    const isNew = dayjs().diff(activeProject.createdAt, 'day') < NEW_PROJECT_DAYS;
    const isWanted = !setupState.hasSentEmail || (path !== null && isNew);
    const isFinished = steps.every(step => step.done);
    if (!isWanted || (isFinished && choice === 'dismissed')) phase = 'none';
    else if (choice === 'dismissed') phase = 'dismissed';
    else phase = isFinished ? 'finished' : 'active';
  }

  return {phase, path, steps, setupState, choice, choose};
}

/**
 * Whether an onboarding page may show. A project that needs no guide goes to the dashboard instead.
 * A page that is open when the first email goes out stays, to show it arrive.
 */
export function useOnboardingGate(): boolean {
  const router = useRouter();
  const {activeProject} = useActiveProject();
  const {phase} = useOnboarding();
  const [openedFor, setOpenedFor] = useState<string | null>(null);

  const isOpen = phase !== 'loading' && phase !== 'none';
  if (isOpen && activeProject && openedFor !== activeProject.id) setOpenedFor(activeProject.id);

  const wasOpen = openedFor !== null && openedFor === activeProject?.id;
  const isPast = phase === 'none' && !wasOpen;

  useEffect(() => {
    if (isPast) void router.replace('/');
  }, [isPast, router]);

  return isOpen || wasOpen;
}
