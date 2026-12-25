import {useRouter} from 'next/router';
import {useEffect} from 'react';

import {ConnectApp} from '../../components/onboarding/ConnectApp';
import {OnboardingPathPage} from '../../components/onboarding/OnboardingPathPage';
import {PromptBuilder} from '../../components/onboarding/PromptBuilder';
import {useConfig} from '../../lib/hooks/useConfig';

export default function OnboardingAgent() {
  const router = useRouter();
  const {data: config} = useConfig();
  const url = config && config.features.mcp.url;

  // Self-hosted without the hosted MCP server: there is nothing to connect to
  useEffect(() => {
    if (url === null) void router.replace('/onboarding');
  }, [url, router]);

  if (!url) return null;

  return (
    <OnboardingPathPage
      path="agent"
      content={{
        connect: (
          <div className="border-t border-neutral-100 pt-4">
            <ConnectApp />
          </div>
        ),
        build: (
          <div className="border-t border-neutral-100 pt-4">
            <PromptBuilder />
          </div>
        ),
      }}
    />
  );
}
