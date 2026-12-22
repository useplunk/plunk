import {Check, Cloud, GitBranch, Megaphone, Send, Users, Workflow} from 'lucide-react';
import React from 'react';

import {SnippetRow, StatusPill, UICard} from './fragments';

/**
 * The open-source page's graphics. They show the two places the same code
 * runs and what a self-hosted install is made of, taken from the Docker
 * docs (apps/wiki/content/docs/self-hosting/docker.mdx).
 */

// docker compose v2 output; container names are docker-compose.yml's.
const started = ['plunk-postgres', 'plunk-redis', 'plunk-minio', 'plunk-ntfy', 'plunk'];

/**
 * The hero: the repository started on your own server, wide, with Plunk Cloud on a card at its right edge from lg: the
 * same code, run by you or by us.
 */
export function OpenSourceSnippet() {
  return (
    <div className={'relative px-5 py-10 sm:px-12 sm:py-16'}>
      <div className={'relative w-full lg:ml-[8%] lg:w-[42rem]'}>
        <UICard className={'overflow-hidden'}>
          <div className={'border-b border-neutral-200 bg-neutral-50 px-5 py-4'}>
            <SnippetRow
              icon={GitBranch}
              label={'github.com'}
              title={'useplunk/plunk'}
              trailing={<StatusPill>AGPL-3.0</StatusPill>}
            />
          </div>
          <ComposeOutput className={'px-5 py-5 sm:text-ui'} />
        </UICard>

        <UICard className={'absolute left-full top-16 hidden w-72 -translate-x-4 p-5 shadow-lg lg:block'}>
          <SnippetRow icon={Cloud} label={'Or let us run it'} title={'Plunk Cloud'} />
          <div className={'mt-4 flex items-center justify-between border-t border-neutral-100 pt-4'}>
            <span className={'text-ui text-neutral-600'}>Hosted in Germany</span>
            <StatusPill tone={'ok'}>Live</StatusPill>
          </div>
        </UICard>
      </div>
    </div>
  );
}

/** What `docker compose up -d` prints for the stack, used by the hero and the EU page. */
export function ComposeOutput({className = ''}: {className?: string}) {
  return (
    <div className={`space-y-2 font-code text-label leading-relaxed ${className}`}>
      <p className={'text-neutral-900'}>
        <span className={'text-neutral-500'}>$</span> docker compose up -d
      </p>
      {started.map(name => (
        <p key={name} className={'flex items-center gap-2 text-neutral-700'}>
          <Check className={'h-3.5 w-3.5 flex-shrink-0 text-ok'} strokeWidth={2.5} aria-hidden />
          <span className={'truncate'}>Container {name}</span>
          <span className={'ml-auto text-neutral-500'}>Started</span>
        </p>
      ))}
    </div>
  );
}

/** Self-hosting as a tile picture: the stack starting on your server. */
export function ComposeUpPicture() {
  return (
    <UICard>
      <ComposeOutput className={'px-4 py-4'} />
    </UICard>
  );
}

const platform = [
  {icon: Send, label: 'Transactional', title: 'Reset your password'},
  {icon: Megaphone, label: 'Campaign', title: 'December update'},
  {icon: Workflow, label: 'Workflow', title: 'Onboarding'},
];

/** Three kinds of sending, one contact list under them. */
export function OsPlatformPicture() {
  return (
    <UICard>
      <div className={'divide-y divide-neutral-100'}>
        {platform.map(item => (
          <div key={item.label} className={'px-4 py-3'}>
            <SnippetRow icon={item.icon} label={item.label} title={item.title} />
          </div>
        ))}
      </div>
      <div className={'flex items-center justify-between gap-4 border-t border-neutral-200 bg-neutral-50 px-4 py-3'}>
        <span className={'flex items-center gap-2 text-ui font-semibold text-neutral-900'}>
          <Users className={'h-4 w-4 text-neutral-500'} strokeWidth={1.75} aria-hidden />
          Contacts
        </span>
        <span className={'text-ui tabular-nums text-neutral-600'}>12,480</span>
      </div>
    </UICard>
  );
}

/** The repository, described by facts that do not drift. */
export function RepositoryFragment() {
  const rows = [
    {label: 'License', value: 'AGPL-3.0'},
    {label: 'Language', value: 'TypeScript'},
    {label: 'License fee', value: 'None'},
  ];

  return (
    <UICard>
      <div className={'p-4'}>
        <SnippetRow icon={GitBranch} label={'GitHub'} title={'useplunk/plunk'} />
      </div>
      <div className={'divide-y divide-neutral-100 border-t border-neutral-100'}>
        {rows.map(row => (
          <div key={row.label} className={'flex items-center justify-between gap-4 px-4 py-3'}>
            <span className={'text-ui text-neutral-700'}>{row.label}</span>
            <span className={'text-ui font-semibold text-neutral-900'}>{row.value}</span>
          </div>
        ))}
      </div>
    </UICard>
  );
}

/**
 * Self-hosted Plunk on your own AWS account. The price is SES's a-la-carte
 * outbound rate, checked on aws.amazon.com/ses/pricing on 2026-12-21.
 */
export function OsSesPicture() {
  return (
    <UICard>
      <div className={'p-4'}>
        <SnippetRow
          icon={Cloud}
          label={'Your AWS account'}
          title={'Amazon SES'}
          trailing={<StatusPill tone={'ok'}>Connected</StatusPill>}
        />
      </div>
      <div className={'flex items-center justify-between gap-4 border-t border-neutral-100 px-4 py-3'}>
        <span className={'text-ui text-neutral-600'}>Per 1,000 emails</span>
        <span className={'text-ui font-semibold tabular-nums text-neutral-900'}>$0.10</span>
      </div>
    </UICard>
  );
}

const parity = ['Workflows', 'Segments', 'Inbound email', 'MCP server'];

/** Self-hosted and Cloud run the same code, so every row is ticked on both sides. */
export function OsParityPicture() {
  return (
    <UICard>
      <div className={'grid grid-cols-[1fr_4.5rem_3rem] sm:grid-cols-[1fr_5.5rem_5.5rem] gap-2 border-b border-neutral-100 px-4 py-2.5 text-label text-neutral-500'}>
        <span />
        <span className={'text-center'}>Self-hosted</span>
        <span className={'text-center'}>Cloud</span>
      </div>
      <ul className={'divide-y divide-neutral-100'}>
        {parity.map(item => (
          <li key={item} className={'grid grid-cols-[1fr_4.5rem_3rem] sm:grid-cols-[1fr_5.5rem_5.5rem] items-center gap-2 px-4 py-3'}>
            <span className={'truncate text-ui font-semibold text-neutral-900'}>{item}</span>
            <Check className={'mx-auto h-4 w-4 text-ok'} strokeWidth={2.5} aria-label={'Included'} />
            <Check className={'mx-auto h-4 w-4 text-ok'} strokeWidth={2.5} aria-label={'Included'} />
          </li>
        ))}
      </ul>
    </UICard>
  );
}

/** Plunk Cloud's price (the free plan isn't promoted in pricing content, playbook section 2). Checked on useplunk.com/pricing on 2026-12-21. */
export function OsCloudPicture() {
  return (
    <UICard className={'p-5'}>
      <SnippetRow icon={Cloud} label={'Hosted in Germany'} title={'Plunk Cloud'} trailing={<StatusPill tone={'ok'}>Live</StatusPill>} />
      <p className={'mt-5 font-display text-h3 font-bold tabular-nums text-neutral-900'}>
        €0.001 <span className={'text-ui font-normal text-neutral-600'}>per email</span>
      </p>
      <p className={'mt-1 text-ui text-neutral-600'}>Unlimited contacts</p>
    </UICard>
  );
}
