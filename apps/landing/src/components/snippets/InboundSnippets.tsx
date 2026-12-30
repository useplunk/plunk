import {AtSign, Mail, Split, Webhook, Workflow} from 'lucide-react';
import React from 'react';

import {Avatar, SnippetIcon, SnippetRow, StatusPill, TimeAgo, UICard} from './fragments';

/**
 * Pictures of inbound email (receiving-emails.mdx): a message arriving, what
 * Plunk does with it, and what a workflow can do next. Plunk records the
 * spam, virus and authentication verdicts but never blocks on them, so no
 * picture shows a message being filtered out.
 */

/** A message as it arrived, sender first. */
function InboundMessage({className = ''}: {className?: string}) {
  return (
    <div className={`always-light rounded-xl border border-neutral-200 bg-white shadow-lg ${className}`}>
      <div className={'flex items-center gap-3 border-b border-neutral-100 px-5 py-4'}>
        <Avatar name={'Ana Ruiz'} />
        <div className={'min-w-0'}>
          <p className={'truncate text-ui font-semibold text-neutral-900'}>Ana Ruiz</p>
          <p className={'truncate text-label text-neutral-500'}>To support@acme.com</p>
        </div>
      </div>
      <div className={'px-5 py-5'}>
        <p className={'font-display text-lead font-bold text-neutral-900'}>Resend my invoice?</p>
        <p className={'mt-3 text-ui text-neutral-700'}>
          Hi, I can’t find the invoice for November. Could you send it again?
        </p>
        <p className={'mt-3 text-ui text-neutral-700'}>Thanks, Ana</p>
      </div>
    </div>
  );
}

const after = [
  {
    key: 'contact',
    node: (
      <SnippetRow
        leading={<Avatar name={'Ana Ruiz'} />}
        label={'New contact'}
        labelPosition={'below'}
        title={'Ana Ruiz'}
      />
    ),
  },
  {key: 'workflow', node: <SnippetRow icon={Workflow} label={'Workflow started'} title={'Support reply'} />},
  {
    key: 'reply',
    node: (
      <SnippetRow
        icon={Mail}
        label={'Auto-reply'}
        title={'We got your message'}
        trailing={
          // Hidden on phones, where the title needs the row's width
          <span className={'hidden sm:contents'}>
            <StatusPill tone={'ok'}>Delivered</StatusPill>
          </span>
        }
      />
    ),
  },
];

/**
 * The hero: Ana's message, large, and the three things that followed it.
 * Side by side from lg, stacked below.
 */
export function InboundHeroPicture() {
  return (
    <div className={'flex flex-col items-center gap-6 px-5 py-12 sm:px-12 sm:py-20 lg:flex-row lg:justify-center lg:gap-0'}>
      <InboundMessage className={'w-full max-w-md lg:flex-shrink-0'} />

      <span aria-hidden className={'h-6 w-px bg-neutral-300 lg:h-px lg:w-16 lg:flex-shrink-0'} />

      <div className={'flex w-full max-w-sm flex-col items-center lg:flex-shrink-0'}>
        {after.map((step, i) => (
          <React.Fragment key={step.key}>
            {i > 0 && <span aria-hidden className={'h-5 w-px bg-neutral-300'} />}
            <UICard className={'w-full px-4 py-3'}>{step.node}</UICard>
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

const addresses = ['support@acme.com', 'billing@acme.com', 'anything@acme.com'];

/** Three addresses at one domain, all arriving. */
export function InboundAddressesPicture() {
  return (
    <UICard className={'divide-y divide-neutral-100'}>
      {addresses.map(address => (
        <div key={address} className={'flex items-center gap-3 px-4 py-3'}>
          <SnippetIcon icon={AtSign} />
          <span className={'truncate text-ui font-semibold text-neutral-900'}>{address}</span>
        </div>
      ))}
    </UICard>
  );
}

/** Whoever wrote in, now a contact. */
export function InboundContactPicture() {
  return (
    <UICard className={'px-4 py-3'}>
      <SnippetRow
        leading={<Avatar name={'Marco Silva'} />}
        label={'New contact · wrote to sales@'}
        labelPosition={'below'}
        title={'Marco Silva'}
        trailing={<TimeAgo>just now</TimeAgo>}
      />
    </UICard>
  );
}

/** The auto-reply, as Ana gets it. */
export function InboundReplyPicture() {
  return (
    <div className={'always-light rounded-xl border border-neutral-200 bg-white px-6 py-6 shadow-fragment'}>
      <p className={'text-label text-neutral-500'}>Re: Resend my invoice?</p>
      <p className={'mt-3 text-lead text-neutral-900'}>Thanks, Ana. We got your message and will answer within a day.</p>
    </div>
  );
}

/** The message handed to your own tool by a webhook step. */
export function InboundForwardPicture() {
  const fields = [
    {key: 'from', value: '"ana@ruiz.studio"'},
    {key: 'subject', value: '"Resend my invoice?"'},
    {key: 'body', value: '"Hi, I can’t find…"'},
  ];

  return (
    <UICard className={'overflow-hidden'}>
      <div className={'px-4 py-3'}>
        <SnippetRow
          icon={Webhook}
          label={'Webhook · POST'}
          title={'helpdesk.acme.com/tickets'}
          trailing={<StatusPill tone={'ok'}>200</StatusPill>}
        />
      </div>
      <dl className={'space-y-1.5 border-t border-neutral-100 px-4 py-3.5 font-code text-label'}>
        {fields.map(field => (
          <div key={field.key} className={'flex gap-2 whitespace-nowrap'}>
            <dt className={'text-neutral-500'}>{field.key}:</dt>
            <dd className={'truncate text-neutral-900'}>{field.value}</dd>
          </div>
        ))}
      </dl>
    </UICard>
  );
}

const verdicts = ['Spam', 'Virus', 'SPF', 'DKIM', 'DMARC'];

/** A branch on the address, with the checks Plunk recorded on the message. */
export function InboundRoutePicture() {
  return (
    <UICard className={'p-4'}>
      <SnippetRow icon={Split} label={'Condition'} title={'Sent to billing@acme.com?'} />
      <ul className={'mt-4 flex flex-wrap gap-2 border-t border-neutral-100 pt-4'}>
        {verdicts.map(verdict => (
          <li key={verdict}>
            <StatusPill tone={'ok'}>{verdict} pass</StatusPill>
          </li>
        ))}
      </ul>
    </UICard>
  );
}
