import {motion} from 'framer-motion';
import {FolderPlus, Globe, Mail, Workflow} from 'lucide-react';
import React from 'react';

import {SnippetRow, StatusPill, UICard} from '../snippets/fragments';
import {EASE} from '../../lib/motion';

/**
 * An agent setting up a whole project from one request, then stopping before
 * anything sends. Each row is something the MCP server can do today (create a
 * project, add a domain, create a template, build a workflow), and the
 * approval is the confirmation it asks for before turning on a workflow with
 * email steps. Keep it to what the tools do, so the picture stays true.
 */

const steps: {icon: React.ElementType; label: string; title: string; status?: React.ReactNode}[] = [
  {icon: FolderPlus, label: 'Created project', title: 'Acme'},
  {icon: Globe, label: 'Added domain', title: 'acme.com', status: <StatusPill tone={'ok'}>Verified</StatusPill>},
  {icon: Mail, label: 'Created template', title: 'Welcome to Acme'},
  {icon: Workflow, label: 'Built workflow', title: 'New sign-up', status: <StatusPill>Off</StatusPill>},
];

export function AgentSetup() {
  const reveal = (i: number) => ({
    initial: {opacity: 0, y: 8},
    whileInView: {opacity: 1, y: 0},
    viewport: {once: true, margin: '-10%'} as const,
    transition: {duration: 0.45, delay: i * 0.18, ease: EASE},
  });

  return (
    <div className={'rounded-card bg-tile px-6 py-10 sm:px-12 sm:py-14'} data-nosnippet>
      <div className={'mx-auto flex w-full max-w-lg flex-col gap-5'}>
        <motion.p
          {...reveal(0)}
          className={'max-w-[85%] self-end rounded-2xl rounded-br-md bg-neutral-900 px-4 py-2.5 text-ui text-white'}
        >
          Set up Plunk for acme.com and welcome everyone who signs up.
        </motion.p>

        <UICard className={'divide-y divide-neutral-100'}>
          {steps.map((step, i) => (
            <motion.div key={step.label} {...reveal(i + 1)} className={'px-4 py-3'}>
              <SnippetRow icon={step.icon} label={step.label} title={step.title} trailing={step.status} />
            </motion.div>
          ))}
        </UICard>

        <motion.div {...reveal(steps.length + 1)}>
          <UICard className={'p-5'}>
            <p className={'text-ui font-semibold text-neutral-900'}>Turn on “New sign-up”?</p>
            <p className={'mt-1 text-ui text-neutral-600'}>It emails everyone who signs up from now on.</p>
            <div className={'mt-4 flex flex-wrap gap-2'}>
              <span className={'rounded-full bg-neutral-900 px-4 py-2 text-ui font-semibold text-white'}>Turn on</span>
              <span className={'rounded-full border border-neutral-300 px-4 py-2 text-ui font-semibold text-neutral-900'}>
                Not yet
              </span>
            </div>
          </UICard>
        </motion.div>
      </div>
    </div>
  );
}
