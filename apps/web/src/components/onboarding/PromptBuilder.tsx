import {Button, cn, Skeleton} from '@plunk/ui';
import {Check, CircleCheck, Copy} from 'lucide-react';
import Link from 'next/link';
import {useState} from 'react';

import {useActiveProject} from '../../lib/contexts/ActiveProjectProvider';
import {useCopy} from '../../lib/hooks/useCopy';
import {useDomains} from '../../lib/hooks/useDomains';
import {useProjectSetupState} from '../../lib/hooks/useProjectSetupState';
import {CopiedSwap} from '../CopiedSwap';

import {type Goal, GOALS, setupPrompt} from './setupPrompt';

const linkClassName =
  'rounded font-medium text-neutral-900 underline decoration-neutral-400 underline-offset-2 hover:decoration-neutral-900 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none';

/** Choose what the AI app should set up, and copy the prompt for it. Then shows that it started. */
export function PromptBuilder() {
  const {activeProject} = useActiveProject();
  const {domains} = useDomains(activeProject?.id);
  const {setupState} = useProjectSetupState(activeProject?.id, {poll: true});
  const [goals, setGoals] = useState<ReadonlySet<Goal>>(new Set(['welcome']));
  const prompt = useCopy();
  const followUp = useCopy();

  if (!activeProject || !domains || !setupState) return <Skeleton className="h-64 rounded-lg" />;

  const domain = domains.find(({verified}) => verified) ?? domains[0];
  const text = setupPrompt({
    project: activeProject.name,
    domain: domain && {name: domain.domain, verified: domain.verified},
    goals,
  });
  const goOn = domain?.verified ? `${domain.domain} is verified. Create everything now.` : null;

  const toggle = (goal: Goal) =>
    setGoals(current => {
      const next = new Set(current);
      if (!next.delete(goal)) next.add(goal);
      return next;
    });

  return (
    <div className="space-y-4">
      {setupState.hasContent && (
        <p role="status" className="flex items-start gap-2 text-sm text-neutral-900">
          <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />
          <span className="min-w-0 text-pretty">
            The first results are in. Check them under{' '}
            <Link href="/templates" className={linkClassName}>
              Templates
            </Link>
            ,{' '}
            <Link href="/workflows" className={linkClassName}>
              Workflows
            </Link>{' '}
            and{' '}
            <Link href="/campaigns" className={linkClassName}>
              Campaigns
            </Link>
            , then turn on or send what you like.
          </span>
        </p>
      )}

      <div role="group" aria-label="What to set up" className="flex flex-wrap gap-2">
        {GOALS.map(({id, label}) => {
          const isChosen = goals.has(id);
          return (
            <button
              key={id}
              type="button"
              aria-pressed={isChosen}
              onClick={() => toggle(id)}
              className={cn(
                'flex h-9 items-center gap-1.5 rounded-md border px-3 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none',
                isChosen
                  ? 'border-neutral-900 bg-neutral-100 text-neutral-900'
                  : 'border-neutral-200 bg-white text-neutral-600 hover:border-neutral-400 hover:text-neutral-900',
              )}
            >
              {isChosen && <Check aria-hidden className="h-3.5 w-3.5" />}
              {label}
            </button>
          );
        })}
      </div>

      <div className="overflow-hidden rounded-lg border border-neutral-200">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 py-2.5 pr-2.5 pl-4">
          <p className="text-xs text-neutral-500">Change anything you like after you paste it.</p>
          <Button type="button" size="sm" onClick={() => void prompt.copy(text)}>
            <CopiedSwap copied={prompt.copied} idle={<Copy />} done={<Check />} />
            {prompt.copied ? 'Copied' : 'Copy prompt'}
          </Button>
        </div>
        <p className="bg-neutral-50 px-4 py-3.5 text-[13px] leading-relaxed break-words whitespace-pre-wrap text-neutral-900">
          {text}
        </p>
      </div>

      {goOn && !setupState.hasContent && (
        <p className="text-sm text-pretty text-neutral-600">
          Gave it the prompt before your domain was verified? Tell it “{goOn}”{' '}
          <button
            type="button"
            onClick={() => void followUp.copy(goOn)}
            className={cn(linkClassName, 'cursor-pointer')}
          >
            {followUp.copied ? 'Copied' : 'Copy'}
          </button>
        </p>
      )}
    </div>
  );
}
