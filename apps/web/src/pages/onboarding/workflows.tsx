import {Skeleton} from '@plunk/ui';

import {ApiKeyDisplay} from '../../components/ApiKeyDisplay';
import {apiSnippets} from '../../components/onboarding/apiSnippets';
import {CodeTabs} from '../../components/onboarding/CodeTabs';
import {OnboardingPathPage} from '../../components/onboarding/OnboardingPathPage';
import {useActiveProject} from '../../lib/contexts/ActiveProjectProvider';

export default function OnboardingWorkflows() {
  const {activeProject} = useActiveProject();

  return (
    <OnboardingPathPage
      path="workflows"
      content={{
        track: (
          <div className="flex flex-col gap-3 border-t border-neutral-100 pt-4">
            {activeProject ? (
              <ApiKeyDisplay
                label="Public key"
                value={activeProject.public}
                description="Use this key to track events from browsers or clients."
              />
            ) : (
              <Skeleton className="h-16 rounded-lg" />
            )}
            <CodeTabs
              snippets={apiSnippets('/v1/track', activeProject?.public ?? 'pk_your_public_key', {
                event: 'user.signed-up',
                email: 'user@example.com',
                data: {plan: 'pro'},
              })}
            />
          </div>
        ),
      }}
    />
  );
}
