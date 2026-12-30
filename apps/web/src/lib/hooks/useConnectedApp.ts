import type {ConnectedApp} from '@plunk/types';
import useSWR from 'swr';

import {useConfig} from './useConfig';

/**
 * The AI app of this user that can work in the project, through the hosted MCP server. `limited` is one
 * that is connected but can't: it is read-only, or was given other projects. `url` is null without that server.
 */
export function useConnectedApp(projectId: string | undefined, {poll = false}: {poll?: boolean} = {}) {
  const {data: config} = useConfig();
  const url = config && config.features.mcp.url;
  const {data: apps, error} = useSWR<ConnectedApp[], unknown>(projectId && url ? '/users/@me/connections' : null, {
    refreshInterval: poll ? 5_000 : 0,
  });

  const app = apps?.find(
    ({readOnly, allProjects, projectIds}) => !readOnly && (allProjects || projectIds.includes(projectId!)),
  );

  return {
    url,
    app,
    limited: app ? undefined : apps?.[0],
    isLoading: Boolean(projectId) && !apps && !error && url !== null,
  };
}
