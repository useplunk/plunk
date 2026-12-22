import {Check, FolderPlus, Globe, Mail, Megaphone, Workflow} from 'lucide-react';
import React from 'react';

import {ChoiceList, SnippetRow, StatusPill, TimeAgo, UICard} from './fragments';

/**
 * Pictures of the MCP server (apps/mcp): what an agent builds from one
 * request, the sends it holds for you, and how it connects. Every row is a
 * real tool's result; nothing here claims the agent runs the whole account.
 */

const built = [
  {icon: FolderPlus, label: 'Created project', title: 'Acme'},
  {icon: Globe, label: 'Added domain', title: 'acme.com', status: <StatusPill>5 DNS records</StatusPill>},
  {icon: Mail, label: 'Created template', title: 'Welcome to Acme'},
  {icon: Workflow, label: 'Built workflow', title: 'New sign-up', status: <StatusPill>Off</StatusPill>},
];

/** The person's request, as a sent chat bubble. */
function Ask({children}: {children: React.ReactNode}) {
  return (
    <p className={'max-w-[85%] self-end rounded-2xl rounded-br-md bg-neutral-900 px-4 py-2.5 text-ui text-white'}>
      {children}
    </p>
  );
}

/**
 * The hero: the request, the agent's answer with the four things it built,
 * and the welcome email it wrote on a card straddling the thread's right edge
 * from lg. The workflow is left off, which is what the server does until you
 * turn it on. No captions: the pills and the email say it.
 */
export function McpHeroPicture() {
  return (
    <div className={'relative h-[34rem] px-5 pt-10 sm:h-[36rem] sm:px-12 sm:pt-14'}>
      <div className={'relative mx-auto w-full max-w-lg lg:mx-0 lg:ml-[14%]'}>
        <UICard className={'flex flex-col gap-4 rounded-b-none border-b-0 p-5 pb-24 sm:p-6 sm:pb-24'}>
          <Ask>Set up Acme: add acme.com and welcome everyone who signs up.</Ask>
          <p className={'text-ui text-neutral-700'}>Done.</p>
          <div className={'divide-y divide-neutral-100 rounded-xl border border-neutral-200'}>
            {built.map(step => (
              <div key={step.label} className={'px-4 py-3'}>
                <SnippetRow icon={step.icon} label={step.label} title={step.title} trailing={step.status} />
              </div>
            ))}
          </div>
        </UICard>

        <div className={'absolute left-full top-20 hidden w-[22rem] -translate-x-4 lg:block'}>
          <div className={'always-light rounded-xl border border-neutral-200 bg-white px-6 py-6 shadow-lg'}>
            <p className={'font-display text-lead font-bold text-neutral-900'}>Welcome to Acme</p>
            <p className={'mt-3 text-ui text-neutral-700'}>Hi Ana, thanks for signing up.</p>
            <p className={'mt-2 text-ui text-neutral-700'}>Here are three things to try in your first week.</p>
            <span className={'mt-5 inline-block rounded-lg bg-neutral-900 px-4 py-2.5 text-ui font-semibold text-white'}>
              Open your dashboard
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

const held = [
  {icon: Megaphone, label: 'Campaign · 2,455 contacts', title: 'December update'},
  {icon: Mail, label: 'Email · 3 recipients', title: 'Your invoice is ready'},
  {icon: Workflow, label: 'Turn on workflow', title: 'New sign-up'},
];

/** Everything that would reach several people, held for your answer. */
export function McpWaitPicture() {
  return (
    <UICard className={'divide-y divide-neutral-100'}>
      {held.map(item => (
        <div key={item.title} className={'px-4 py-3'}>
          <SnippetRow
            icon={item.icon}
            label={item.label}
            title={item.title}
            trailing={<StatusPill>Waiting for you</StatusPill>}
          />
        </div>
      ))}
    </UICard>
  );
}

/** A question about one email, answered from its status. */
export function McpStatusPicture() {
  return (
    <div className={'flex flex-col gap-3'}>
      <Ask>Did the reset email reach Ana?</Ask>
      <UICard className={'px-4 py-3'}>
        <div className={'flex items-center gap-3'}>
          <span className={'min-w-0 flex-1 truncate text-ui font-semibold text-neutral-900'}>Reset your password</span>
          <StatusPill tone={'ok'}>Delivered</StatusPill>
          <TimeAgo>09:41</TimeAgo>
        </div>
      </UICard>
    </div>
  );
}

/** The access choice you make when you sign in. */
export function McpAccessPicture() {
  return (
    <ChoiceList
      options={[
        {title: 'Full access'},
        {title: 'Read only', selected: true},
      ]}
    />
  );
}

const checks = [
  {label: 'When this event arrives', title: 'user.signup'},
  {label: 'Send email', title: 'Welcome to Acme'},
  {label: 'Wait', title: '2 days'},
];

/** A workflow whose every step passed its check, ready to turn on. */
export function McpWorkflowPicture() {
  return (
    <UICard>
      <ul className={'divide-y divide-neutral-100'}>
        {checks.map(step => (
          <li key={step.label} className={'flex items-center gap-3 px-4 py-3'}>
            <span className={'min-w-0 flex-1'}>
              <span className={'block truncate text-label text-neutral-500'}>{step.label}</span>
              <span className={'block truncate text-ui font-semibold text-neutral-900'}>{step.title}</span>
            </span>
            <Check className={'h-4 w-4 flex-shrink-0 text-ok'} strokeWidth={2.25} aria-label={'Checked'} />
          </li>
        ))}
      </ul>
      <div className={'flex items-center justify-between gap-3 border-t border-neutral-100 px-4 py-3'}>
        <span className={'text-ui font-semibold text-neutral-900'}>New sign-up</span>
        <StatusPill tone={'ok'}>Ready to turn on</StatusPill>
      </div>
    </UICard>
  );
}

const MCP_URL = 'https://mcp.useplunk.com/mcp';

const clients = [
  {name: 'Claude', how: 'Settings → Connectors'},
  {name: 'Claude Code', how: 'claude mcp add'},
  {name: 'Cursor and others', how: '@plunk/mcp with a key'},
];

/** The one address, and where each client takes it. */
export function McpConnectPicture() {
  return (
    <UICard>
      <p className={'truncate px-4 py-3.5 font-code text-ui text-neutral-900'}>{MCP_URL}</p>
      <ul className={'divide-y divide-neutral-100 border-t border-neutral-100'}>
        {clients.map(client => (
          <li key={client.name} className={'flex items-center justify-between gap-4 px-4 py-3'}>
            <span className={'text-ui font-semibold text-neutral-900'}>{client.name}</span>
            <span className={'truncate text-label text-neutral-500'}>{client.how}</span>
          </li>
        ))}
      </ul>
    </UICard>
  );
}
