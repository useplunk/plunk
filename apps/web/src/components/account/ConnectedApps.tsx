import type {ConnectedApp} from '@plunk/types';
import {Button, ConfirmDialog} from '@plunk/ui';
import {Check, Copy, Unplug} from 'lucide-react';
import {useState} from 'react';
import {toast} from 'sonner';
import useSWR from 'swr';

import {formatRelativeTime} from '../../lib/format';
import {useConfig} from '../../lib/hooks/useConfig';
import {useCopy} from '../../lib/hooks/useCopy';
import {errorText, network} from '../../lib/network';
import {CopiedSwap} from '../CopiedSwap';

import {AccountRow, AccountRows, AccountSection} from './AccountSection';

function accessText(app: ConnectedApp): string {
  const projects = app.allProjects ? 'All projects' : app.projectNames.join(', ') || 'No projects yet';
  const used = app.lastUsedAt ? `Last used ${formatRelativeTime(app.lastUsedAt)}` : 'Never used';
  return [projects, app.readOnly ? 'Read only' : 'Full access', used].join(' · ');
}

/** AI apps that can use this account, and the address to connect another. Hidden without a hosted MCP server. */
export function ConnectedApps() {
  const {data: config} = useConfig();
  const url = config?.features.mcp.url;
  const {data: apps, mutate} = useSWR<ConnectedApp[]>(url ? '/users/@me/connections' : null);
  const {copied, copy} = useCopy();
  const [disconnecting, setDisconnecting] = useState<ConnectedApp | null>(null);

  if (!url) return null;

  const disconnect = async (app: ConnectedApp) => {
    try {
      await network.fetch('DELETE', `/users/@me/connections/${app.id}`);
      toast.success(`${app.name} disconnected`);
    } catch (error) {
      toast.error(errorText(error, 'Couldn’t disconnect the app. Try again.'));
    }
    await mutate();
  };

  return (
    <AccountSection title="Connected apps" description="AI apps that can work in Plunk for you.">
      <AccountRows>
        {apps?.map(app => (
          <AccountRow
            key={app.id}
            title={app.name}
            detail={accessText(app)}
            action={
              <Button type="button" variant="outline" size="sm" onClick={() => setDisconnecting(app)}>
                Disconnect
              </Button>
            }
          />
        ))}
        <AccountRow
          title="Connect an app"
          detail={
            <>
              Add this address in Claude, ChatGPT or another app that supports MCP:
              <code className="mt-0.5 block font-mono text-xs break-all text-neutral-700 select-all">{url}</code>
            </>
          }
          action={
            <Button type="button" variant="outline" size="sm" onClick={() => void copy(url)}>
              <CopiedSwap copied={copied} idle={<Copy />} done={<Check className="text-green-600" />} />
              {copied ? 'Copied' : 'Copy'}
            </Button>
          }
        />
      </AccountRows>

      <ConfirmDialog
        open={disconnecting !== null}
        onOpenChange={open => !open && setDisconnecting(null)}
        onConfirm={() => (disconnecting ? disconnect(disconnecting) : undefined)}
        icon={Unplug}
        title={`Disconnect ${disconnecting?.name ?? 'this app'}?`}
        description="It loses access right away. What it already made or sent stays. You can connect it again later."
        confirmText="Disconnect"
        loadingText="Disconnecting…"
      />
    </AccountSection>
  );
}
