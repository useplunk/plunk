import type {ApiKeyList, ProjectRecord} from '@plunk/types';
import {Button, Card, CardContent, CardDescription, CardHeader, CardTitle} from '@plunk/ui';
import {Plus} from 'lucide-react';
import Link from 'next/link';
import {useState} from 'react';
import useSWR from 'swr';

import {useCanManageApiKeys} from '../lib/hooks/useProject';

import {ApiKeyDisplay} from './ApiKeyDisplay';
import {ApiKeyFormDialog, maskedKey} from './ApiKeyDialogs';

// The rest are one click away in settings; the home page only needs to show that keys exist.
const SHOWN = 3;

/**
 * The home page's API keys band: the public key to copy, and the secret keys by count, since their
 * values are only shown once. Without any secret key, admins can create one right here.
 */
export function ApiKeysSummary({project}: {project: ProjectRecord}) {
  const {data, mutate} = useSWR<{data: ApiKeyList}>(`/projects/${project.id}/api-keys?status=active`);
  const canManage = useCanManageApiKeys(project.id);
  const [creating, setCreating] = useState(false);

  const keys = data?.data.keys ?? [];

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>API keys</CardTitle>
            <CardDescription>Use these keys to integrate with Plunk</CardDescription>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/settings?tab=general#api-keys">Manage API keys</Link>
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6">
          <ApiKeyDisplay
            label="Public key"
            value={project.public}
            description="Use this key for client-side integrations"
          />
          <div>
            <p className="mb-2 block text-sm font-medium text-neutral-700">Secret keys</p>
            {!data ? (
              <div className="h-9 rounded-lg border border-neutral-200 bg-neutral-50" />
            ) : keys.length > 0 ? (
              <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200">
                {keys.slice(0, SHOWN).map(key => (
                  <li key={key.id} className="flex items-center gap-3 px-3 py-2 text-xs">
                    <span className="min-w-0 flex-1 truncate font-medium text-neutral-900">{key.name}</span>
                    <code className="shrink-0 font-mono text-neutral-500">{maskedKey(key)}</code>
                  </li>
                ))}
                {keys.length > SHOWN && (
                  <li className="px-3 py-2 text-xs">
                    <Link
                      href="/settings?tab=general#api-keys"
                      className="font-medium text-neutral-500 transition-colors hover:text-neutral-900"
                    >
                      {keys.length - SHOWN} more
                    </Link>
                  </li>
                )}
              </ul>
            ) : canManage ? (
              <Button type="button" size="sm" className="h-9" onClick={() => setCreating(true)}>
                <Plus className="h-4 w-4" />
                Create API key
              </Button>
            ) : (
              <p className="flex h-9 items-center text-sm text-neutral-500">
                No secret keys yet. An admin can create one.
              </p>
            )}
            <p className="mt-1 text-xs text-neutral-500">Each secret key is shown once, when it’s created</p>
          </div>
        </div>
      </CardContent>

      <ApiKeyFormDialog
        projectId={project.id}
        open={creating}
        onOpenChange={setCreating}
        onSaved={() => void mutate()}
      />
    </Card>
  );
}
