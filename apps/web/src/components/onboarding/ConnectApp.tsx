import {Button, Skeleton, Tabs, TabsContent, TabsList, TabsTrigger} from '@plunk/ui';
import {Check, CircleAlert, CircleCheck, Clock, Copy, ExternalLink} from 'lucide-react';
import {type ReactNode, useState} from 'react';

import {useActiveProject} from '../../lib/contexts/ActiveProjectProvider';
import {useConnectedApp} from '../../lib/hooks/useConnectedApp';
import {useCopy} from '../../lib/hooks/useCopy';
import {CopiedSwap} from '../CopiedSwap';

interface App {
  id: string;
  name: string;
  /** What to do, in order. */
  steps: ReactNode[];
  /** Opens the app with Plunk filled in, or the page where the address goes. */
  link?: {text: string; href: string};
  /** The address, unless the link carries it already. */
  copy?: string;
}

/** How each app takes the address of the MCP server. All of them then sign in to Plunk in the browser. */
function apps(url: string): App[] {
  const server = {type: 'http', url};
  return [
    {
      id: 'claude',
      name: 'Claude',
      steps: [
        'Open your connectors in Claude and add a custom connector.',
        'Paste this address, add it and choose Connect.',
      ],
      link: {text: 'Open Claude', href: 'https://claude.ai/customize/connectors'},
      copy: url,
    },
    {
      id: 'claude-code',
      name: 'Claude Code',
      steps: ['Run this in the folder of your project. Your browser opens to sign in.'],
      copy: `claude mcp add --transport http plunk ${url}\nclaude mcp login plunk`,
    },
    {
      id: 'chatgpt',
      name: 'ChatGPT',
      steps: [
        'Open Plugins in ChatGPT, choose the plus button and “Add custom MCP server”.',
        'Paste this address as the server URL, choose OAuth and create it.',
        'Install it, then mention it with @ in a chat.',
      ],
      link: {text: 'Open ChatGPT', href: 'https://chatgpt.com/plugins'},
      copy: url,
    },
    {
      id: 'codex',
      name: 'Codex',
      steps: ['Run this in a terminal. Your browser opens to sign in.'],
      copy: `codex mcp add plunk --url ${url}\ncodex mcp login plunk`,
    },
    {
      id: 'cursor',
      name: 'Cursor',
      steps: [
        'Cursor asks to install Plunk, then to sign in.',
        'If nothing opens, add this address under MCP in Cursor’s settings.',
      ],
      link: {
        text: 'Add to Cursor',
        href: `cursor://anysphere.cursor-deeplink/mcp/install?name=plunk&config=${encodeURIComponent(btoa(JSON.stringify({url})))}`,
      },
      copy: url,
    },
    {
      id: 'vscode',
      name: 'VS Code',
      steps: [
        'VS Code shows the server. Install it, start it and sign in.',
        'If nothing opens, run “MCP: Add Server” with this address.',
      ],
      link: {
        text: 'Add to VS Code',
        href: `vscode:mcp/install?${encodeURIComponent(JSON.stringify({name: 'plunk', ...server}))}`,
      },
      copy: url,
    },
    {
      id: 'other',
      name: 'Other',
      steps: ['Add this address in any app that supports remote MCP servers, then sign in.'],
      copy: url,
    },
  ];
}

/** Connects an AI app to the user's account, and says so the moment it is. */
export function ConnectApp() {
  const {activeProject} = useActiveProject();
  const {url, app, limited, isLoading} = useConnectedApp(activeProject?.id, {poll: true});
  const [addingAnother, setAddingAnother] = useState(false);

  if (!activeProject || !url || isLoading) return <Skeleton className="h-40 rounded-lg" />;

  return (
    <div className="space-y-4">
      {app && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <Status icon={<CircleCheck className="text-green-600" />}>
            <span className="font-medium">{app.name}</span> is connected and can work in {activeProject.name}.
          </Status>
          {!addingAnother && (
            <button
              type="button"
              onClick={() => setAddingAnother(true)}
              className="rounded text-sm font-medium text-neutral-600 underline decoration-neutral-400 underline-offset-2 hover:text-neutral-900 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              Connect another app
            </button>
          )}
        </div>
      )}

      {(!app || addingAnother) && <Instructions url={url} />}

      {limited && (
        <Status icon={<CircleAlert className="text-red-600" />}>
          <span className="font-medium">{limited.name}</span> is connected,{' '}
          {limited.readOnly ? 'but can only read' : `but not to ${activeProject.name}`}. Connect it again and choose{' '}
          {limited.readOnly ? 'full access' : 'this project too'}.
        </Status>
      )}
      {!app && !limited && (
        <Status icon={<Clock className="text-amber-600" />}>
          Waiting for your app. You choose what it can do when you sign in.
        </Status>
      )}
    </div>
  );
}

function Status({icon, children}: {icon: ReactNode; children: ReactNode}) {
  return (
    <p
      role="status"
      className="flex items-start gap-2 text-sm text-neutral-900 [&>svg]:mt-0.5 [&>svg]:h-4 [&>svg]:w-4 [&>svg]:shrink-0"
    >
      {icon}
      <span className="min-w-0 text-pretty break-words">{children}</span>
    </p>
  );
}

function Instructions({url}: {url: string}) {
  const all = apps(url);

  return (
    <Tabs defaultValue={all[0]!.id} className="overflow-hidden rounded-lg border border-neutral-200">
      <TabsList className="flex h-auto flex-wrap justify-start gap-1 rounded-none border-b border-neutral-200 bg-transparent px-3 py-2">
        {all.map(({id, name}) => (
          <TabsTrigger
            key={id}
            value={id}
            className="rounded-md px-2.5 py-1 text-xs font-medium text-neutral-500 data-[state=active]:bg-neutral-100 data-[state=active]:text-neutral-900 data-[state=active]:shadow-none"
          >
            {name}
          </TabsTrigger>
        ))}
      </TabsList>
      {all.map(({id, steps, link, copy}) => (
        <TabsContent key={id} value={id} className="mt-0 space-y-3 p-4">
          {steps.length > 1 ? (
            <ol className="list-decimal space-y-1 pl-4 text-sm text-pretty text-neutral-700 marker:text-neutral-500">
              {steps.map((step, index) => (
                <li key={index}>{step}</li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-pretty text-neutral-700">{steps[0]}</p>
          )}
          {copy && <CopyBlock text={copy} />}
          {link && (
            <Button asChild size="sm">
              <a href={link.href} {...(link.href.startsWith('https:') && {target: '_blank', rel: 'noreferrer'})}>
                {link.text}
                {link.href.startsWith('https:') && <ExternalLink />}
              </a>
            </Button>
          )}
        </TabsContent>
      ))}
    </Tabs>
  );
}

function CopyBlock({text}: {text: string}) {
  const {copied, copy} = useCopy();

  return (
    <div className="flex items-start gap-2 rounded-md border border-neutral-200 bg-neutral-50 py-1.5 pr-1.5 pl-3">
      <code className="min-w-0 flex-1 py-1 font-mono text-xs leading-relaxed break-all whitespace-pre-wrap text-neutral-900 select-all">
        {text}
      </code>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={copied ? 'Copied' : 'Copy'}
        onClick={() => void copy(text)}
      >
        <CopiedSwap copied={copied} idle={<Copy />} done={<Check className="text-green-600" />} />
      </Button>
    </div>
  );
}
