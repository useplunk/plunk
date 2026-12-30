import type {McpSchemas} from '@plunk/shared';
import {type ConnectionRequest, ErrorCode} from '@plunk/types';
import {
  Button,
  Checkbox,
  IconSpinner,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@plunk/ui';
import {NextSeo} from '../../components/NextSeo';
import Link from 'next/link';
import {useRouter} from 'next/router';
import {type ReactNode, useEffect, useId, useState} from 'react';
import useSWR from 'swr';

import {AuthLayout, switchLinkClassName} from '../../components/auth/AuthLayout';
import {FieldMessage} from '../../components/FieldMessage';
import {useRequest} from '../../components/useRequest';
import {useConfig} from '../../lib/hooks/useConfig';
import {useProjects} from '../../lib/hooks/useProject';
import {useUser} from '../../lib/hooks/useUser';
import {ApiError, network} from '../../lib/network';
import {forgetConnection, rememberConnection} from '../../lib/pendingConnection';
import {logout} from '../../lib/session';

/** Where an AI app sends the user to let it use their Plunk account (the hosted MCP server's OAuth consent). */
export default function Connect() {
  const router = useRouter();
  // It becomes part of an address, so a link with slashes or dots in it could call any other endpoint
  const uid = /^[\w-]+$/.exec(String(router.query.uid ?? ''))?.[0] ?? null;
  const {data: config} = useConfig();
  const mcpUrl = config?.features.mcp.url;

  // On the MCP server's own address: it recognises this browser by a cookie it set there
  const endpoint = uid && mcpUrl ? `${mcpUrl}/oauth/interaction/${encodeURIComponent(uid)}` : null;
  const {data: request, error} = useSWR<ConnectionRequest, unknown>(endpoint && `${endpoint}/details`, {
    revalidateOnFocus: false,
  });

  useEffect(() => {
    if (!uid) return;
    // network.ts sends them to verify their address, after which they come back here
    if (error instanceof ApiError && error.code === ErrorCode.EMAIL_VERIFICATION_REQUIRED) rememberConnection(uid);
    else if (request || error) forgetConnection();
  }, [uid, request, error]);

  if (error || (config && !mcpUrl) || (router.isReady && !uid)) {
    return (
      <Page
        title="This request has expired"
        description="Go back to your app and connect to Plunk again. Nothing was connected."
      >
        <p className="text-center text-sm">
          <Link href="/" className={switchLinkClassName}>
            Open the dashboard
          </Link>
        </p>
      </Page>
    );
  }

  if (!request || !endpoint || !uid) {
    return (
      <Page title="Connect an app">
        <div className="flex justify-center">
          <IconSpinner />
        </div>
      </Page>
    );
  }

  return <Consent uid={uid} endpoint={endpoint} request={request} />;
}

function Page({
  children,
  ...layout
}: {
  title: string;
  description?: ReactNode;
  tall?: boolean;
  children: ReactNode;
}) {
  return (
    <>
      <NextSeo title="Connect an app" noindex />
      <AuthLayout {...layout}>{children}</AuthLayout>
    </>
  );
}

function Consent({uid, endpoint, request}: {uid: string; endpoint: string; request: ConnectionRequest}) {
  const {data: user} = useUser();
  const {data: projects = []} = useProjects();
  const {send, isBusy, error} = useRequest();

  const [scope, setScope] = useState<'all' | 'some'>('all');
  const [projectIds, setProjectIds] = useState<string[]>([]);
  const [access, setAccess] = useState<'full' | 'read'>('full');
  const [canCreateProjects, setCanCreateProjects] = useState(true);
  const [finished, setFinished] = useState<'connected' | 'cancelled' | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const scopeId = useId();
  const accessId = useId();

  // Without a project there is nothing to choose: all the app can do is create the first one
  const isNewAccount = projects.length === 0;
  const missingProjects = !isNewAccount && scope === 'some' && projectIds.length === 0;

  const finish = async (action: 'approve' | 'deny', body?: McpSchemasInput) => {
    let redirectTo = '';
    const ok = await send(
      async () => {
        ({redirectTo} = await network.fetch<{redirectTo: string}, typeof McpSchemas.connect>(
          'POST',
          `${endpoint}/${action}`,
          body,
        ));
      },
      action === 'approve' ? 'Couldn’t connect the app. Try again.' : 'Couldn’t cancel. You can close this tab.',
    );
    if (!ok) return;

    setFinished(action === 'approve' ? 'connected' : 'cancelled');
    window.location.assign(redirectTo);
  };

  const approve = () => {
    setShowErrors(true);
    if (missingProjects) return;
    void finish('approve', {
      allProjects: !isNewAccount && scope === 'all',
      projectIds: scope === 'some' ? projectIds : [],
      readOnly: !isNewAccount && access === 'read',
      canCreateProjects: isNewAccount || (access === 'full' && canCreateProjects),
    });
  };

  if (finished) {
    return (
      <Page
        title={finished === 'connected' ? `${request.name} is connected` : 'Cancelled'}
        // An app on this computer opens without leaving this page, so it has to read as finished
        description={`Taking you back to ${request.name}. You can close this tab if it stays open.`}
      >
        {null}
      </Page>
    );
  }

  return (
    <Page title={`Connect ${request.name} to Plunk`} tall>
      <form
        onSubmit={event => {
          event.preventDefault();
          approve();
        }}
      >
        <dl className="mb-5 divide-y divide-neutral-200 border-y border-neutral-200 text-sm">
          <Fact term="Account">
            {user?.email}
            <button
              type="button"
              className="mt-0.5 -mr-1 ml-auto block rounded-md px-1 text-[13px] font-normal text-neutral-500 transition-colors hover:text-neutral-900 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              onClick={() => {
                rememberConnection(uid);
                void logout();
              }}
            >
              Switch account
            </button>
          </Fact>
          {request.verifiedHost && <Fact term="Made by">{request.verifiedHost}</Fact>}
          <Fact term="Sends you back to">{request.redirectHost ?? 'An app on this computer'}</Fact>
        </dl>

        {!request.verifiedHost && (
          <p className="mb-5 text-[13px] text-pretty text-neutral-600">
            Any app can call itself “{request.name}”. Only continue if you just started this from an app you trust.
          </p>
        )}

        {isNewAccount ? (
          <p className="mb-6 text-sm text-pretty text-neutral-700">
            You don’t have a project yet. {request.name} can create your first one, set it up and send email from it.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-5">
            <div>
              <Label htmlFor={scopeId} className="mb-1.5 block">
                Projects
              </Label>
              <Select value={scope} onValueChange={value => setScope(value as 'all' | 'some')}>
                <SelectTrigger id={scopeId} className="h-10 bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All projects, including new ones</SelectItem>
                  <SelectItem value="some">Only some projects</SelectItem>
                </SelectContent>
              </Select>
              {scope === 'some' && (
                <>
                  <ul className="mt-2 max-h-44 divide-y divide-neutral-100 overflow-y-auto rounded-lg border border-neutral-200 bg-white">
                    {projects.map(project => (
                      <li key={project.id}>
                        <label className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm text-neutral-900 hover:bg-hover">
                          <Checkbox
                            checked={projectIds.includes(project.id)}
                            onCheckedChange={checked =>
                              setProjectIds(current =>
                                checked === true ? [...current, project.id] : current.filter(id => id !== project.id),
                              )
                            }
                          />
                          <span className="min-w-0 truncate">{project.name}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                  {showErrors && missingProjects && (
                    <FieldMessage error="Choose at least one project." className="mt-1.5" />
                  )}
                </>
              )}
            </div>

            <div>
              <Label htmlFor={accessId} className="mb-1.5 block">
                Access
              </Label>
              <Select value={access} onValueChange={value => setAccess(value as 'full' | 'read')}>
                <SelectTrigger id={accessId} className="h-10 bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ACCESS_OPTIONS.map(option => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="mt-1.5 text-[13px] text-pretty text-neutral-500">
                {ACCESS_OPTIONS.find(option => option.value === access)?.description}
              </p>
            </div>

            {access === 'full' && (
              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-neutral-900">
                <Checkbox
                  checked={canCreateProjects}
                  onCheckedChange={checked => setCanCreateProjects(checked === true)}
                />
                Can create new projects
              </label>
            )}
          </div>
        )}

        <p className="mt-5 text-[13px] text-pretty text-neutral-500">
          It can’t manage API keys, team members or billing. Disconnect it any time from your account page.
        </p>

        {error && <FieldMessage error={error} className="mt-3" />}
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Button
            type="button"
            variant="outline"
            className="h-10 bg-white"
            disabled={isBusy}
            onClick={() => void finish('deny')}
          >
            Cancel
          </Button>
          <Button type="submit" className="h-10" disabled={isBusy}>
            {isBusy && <IconSpinner size="sm" />}
            Connect
          </Button>
        </div>
      </form>
    </Page>
  );
}

type McpSchemasInput = Parameters<typeof network.fetch<unknown, typeof McpSchemas.connect>>[2];

const ACCESS_OPTIONS = [
  {
    value: 'full',
    title: 'Full access',
    description: 'View and change contacts, domains, campaigns and workflows, and send email.',
  },
  {value: 'read', title: 'Read only', description: 'View everything, change and send nothing.'},
] as const;

function Fact({term, children}: {term: string; children: ReactNode}) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-neutral-500">{term}</dt>
      <dd className="min-w-0 text-right font-medium break-words text-neutral-900">{children}</dd>
    </div>
  );
}
