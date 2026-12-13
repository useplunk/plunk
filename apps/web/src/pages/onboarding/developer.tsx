import type {ApiKeyWithSecret} from '@plunk/types';
import {Button, Skeleton} from '@plunk/ui';
import {KeyRound} from 'lucide-react';
import {type ReactNode, useState} from 'react';

import {ApiKeyDisplay} from '../../components/ApiKeyDisplay';
import {apiSnippets} from '../../components/onboarding/apiSnippets';
import {CodeTabs} from '../../components/onboarding/CodeTabs';
import {OnboardingPathPage} from '../../components/onboarding/OnboardingPathPage';
import {ApiKeyFormDialog} from '../../components/settings/ApiKeyDialogs';
import {useActiveProject} from '../../lib/contexts/ActiveProjectProvider';
import {canManageProject} from '../../lib/hooks/useProject';

export default function OnboardingDeveloper() {
  const {activeProject} = useActiveProject();
  const [creatingKey, setCreatingKey] = useState(false);
  // Kept in memory for this page only, so the snippets below work as pasted; it's gone on reload.
  const [createdKey, setCreatedKey] = useState<ApiKeyWithSecret | null>(null);

  let key: ReactNode;
  if (!activeProject) {
    key = <Skeleton className="h-16 rounded-lg" />;
  } else if (createdKey) {
    key = (
      <ApiKeyDisplay
        label={createdKey.name}
        value={createdKey.key}
        description="Filled into the code below until you leave this page. Keep it server-side."
        isSecret
      />
    );
  } else if (canManageProject(activeProject)) {
    key = (
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-neutral-600">The code below uses a placeholder until you create one.</p>
        <Button size="sm" className="sm:flex-shrink-0" onClick={() => setCreatingKey(true)}>
          <KeyRound />
          Create API key
        </Button>
      </div>
    );
  } else {
    key = (
      <p className="text-sm text-neutral-600">
        Only project admins can create keys. Ask one for a key with Emails: write.
      </p>
    );
  }

  return (
    <>
      <OnboardingPathPage
        path="developer"
        content={{
          key: <div className="border-t border-neutral-100 pt-4">{key}</div>,
          send: (
            <CodeTabs
              snippets={apiSnippets('/v1/send', createdKey?.key ?? 'YOUR_SECRET_KEY', {
                to: 'you@example.com',
                subject: 'Hello from Plunk',
                body: '<p>Your first email is live.</p>',
                from: 'sender@yourdomain.com',
              })}
            />
          ),
        }}
      />
      {activeProject && (
        <ApiKeyFormDialog
          projectId={activeProject.id}
          open={creatingKey}
          onClose={() => setCreatingKey(false)}
          onSaved={() => {}}
          onCreated={setCreatedKey}
        />
      )}
    </>
  );
}
