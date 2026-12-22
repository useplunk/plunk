import {Cloud, Globe, Inbox, MailX, Megaphone, Workflow} from 'lucide-react';
import React from 'react';

import {Avatar, SnippetRow, StatusPill, TimeAgo, UICard} from './fragments';

/**
 * Amazon SES as Plunk shows it: the account connected, the events SES sends
 * back turned into contact state, and the domains SES verified. The page
 * sells a dashboard for SES, so every fragment is a screen SES itself lacks.
 */

const sends = [
  {title: 'Reset your password', to: 'ana@acme.com', state: 'Delivered', tone: 'ok' as const, when: 'now'},
  {title: 'Your receipt', to: 'tom@northwind.io', state: 'Opened', tone: 'neutral' as const, when: '2m'},
  {title: 'September product update', to: 'old@contoso.com', state: 'Bounced', tone: 'err' as const, when: '5m'},
  {title: 'Your trial ends tomorrow', to: 'priya@nair.dev', state: 'Clicked', tone: 'neutral' as const, when: '8m'},
  {title: 'Welcome to Acme', to: 'max@weber.de', state: 'Delivered', tone: 'ok' as const, when: '12m'},
  {title: 'Your invoice is ready', to: 'lena@hoffmann.de', state: 'Opened', tone: 'neutral' as const, when: '15m'},
];

/**
 * The SES page's hero: the message log SES itself doesn't give you, wide and
 * running off the stage's foot, under the connected SES account.
 */
export function SesSnippet() {
  return (
    <div className={'relative h-[28rem] px-5 pt-10 [mask-image:linear-gradient(to_bottom,#000_80%,transparent)] sm:h-[32rem] sm:px-12 sm:pt-14'}>
      <UICard className={'w-full overflow-hidden lg:mx-auto lg:w-[52rem]'}>
        <div className={'border-b border-neutral-200 bg-neutral-50 px-5 py-4'}>
          <SnippetRow
            icon={Cloud}
            label={'Amazon SES'}
            title={'eu-west-1'}
            trailing={<StatusPill tone={'ok'}>Connected</StatusPill>}
          />
        </div>
        <div className={'hidden grid-cols-[1fr_12rem_6rem_3rem] gap-4 border-b border-neutral-100 px-5 py-2.5 text-label text-neutral-500 sm:grid'}>
          <span>Email</span>
          <span>To</span>
          <span>Status</span>
          <span className={'text-right'}>Sent</span>
        </div>
        <ul className={'divide-y divide-neutral-100'}>
          {sends.map(send => (
            <li
              key={send.title}
              className={'grid grid-cols-[1fr_auto] items-center gap-4 px-5 py-3 sm:grid-cols-[1fr_12rem_6rem_3rem]'}
            >
              <span className={'min-w-0'}>
                <span className={'block truncate text-ui font-semibold text-neutral-900'}>{send.title}</span>
                <span className={'block truncate text-label text-neutral-500 sm:hidden'}>{send.to}</span>
              </span>
              <span className={'hidden truncate text-ui text-neutral-600 sm:block'}>{send.to}</span>
              <span>
                <StatusPill tone={send.tone}>{send.state}</StatusPill>
              </span>
              <span className={'hidden text-right sm:block'}>
                <TimeAgo>{send.when}</TimeAgo>
              </span>
            </li>
          ))}
        </ul>
      </UICard>
    </div>
  );
}

/** A bounce notification from SES, already acted on. */
export function SesBounceFragment() {
  return (
    <UICard>
      <div className={'p-4'}>
        <SnippetRow
          icon={MailX}
          label={'Hard bounce from SES'}
          title={'old@contoso.com'}
          trailing={<TimeAgo>now</TimeAgo>}
        />
      </div>
      <div className={'flex items-center justify-between gap-4 border-t border-neutral-100 px-4 py-3'}>
        <span className={'text-ui text-neutral-700'}>Contact</span>
        <StatusPill>Unsubscribed</StatusPill>
      </div>
    </UICard>
  );
}

/** A domain SES verified, with the records Plunk set up for it. */
export function SesDomainFragment() {
  const records = ['DKIM', 'Custom MAIL FROM'];

  return (
    <UICard>
      <div className={'p-4'}>
        <SnippetRow icon={Globe} label={'Domain'} title={'acme.com'} />
      </div>
      <ul className={'divide-y divide-neutral-100 border-t border-neutral-100'}>
        {records.map(record => (
          <li key={record} className={'flex items-center justify-between gap-4 px-4 py-2.5'}>
            <span className={'text-ui text-neutral-700'}>{record}</span>
            <StatusPill tone={'ok'}>Verified</StatusPill>
          </li>
        ))}
      </ul>
    </UICard>
  );
}

/** Per-project rates as the dashboard shows them, well under the warning levels. */
export function SesReputationPicture() {
  const rates = [
    {label: 'Bounce rate', value: '0.4%', fill: '8%'},
    {label: 'Complaint rate', value: '0.01%', fill: '3%'},
  ];
  return (
    <UICard className={'p-4'}>
      <div className={'flex items-center justify-between gap-3'}>
        <span className={'text-ui font-semibold text-neutral-900'}>Acme</span>
        <StatusPill tone={'ok'}>Healthy</StatusPill>
      </div>
      <dl className={'mt-4 flex flex-col gap-3 border-t border-neutral-100 pt-4'}>
        {rates.map(rate => (
          <div key={rate.label}>
            <div className={'flex items-baseline justify-between text-ui'}>
              <dt className={'text-neutral-600'}>{rate.label}</dt>
              <dd className={'font-semibold tabular-nums text-neutral-900'}>{rate.value}</dd>
            </div>
            <div className={'mt-1.5 h-1.5 overflow-hidden rounded-full bg-neutral-100'}>
              <div className={'h-full rounded-full bg-ok'} style={{width: rate.fill}} />
            </div>
          </div>
        ))}
      </dl>
    </UICard>
  );
}

const history = [
  {title: 'Your receipt', date: '2 Dec 2026', state: 'Clicked'},
  {title: 'Your trial ends tomorrow', date: '14 Jun 2026', state: 'Opened'},
  {title: 'Welcome to Acme', date: '3 Mar 2025', state: 'Opened'},
];

/** One contact's emails reaching back years: Plunk keeps the record until you delete it. */
export function SesHistoryPicture() {
  return (
    <UICard>
      <div className={'flex items-center gap-3 border-b border-neutral-100 px-4 py-3'}>
        <Avatar name={'Ana Ruiz'} />
        <span className={'text-ui font-semibold text-neutral-900'}>Ana Ruiz</span>
      </div>
      <ul className={'divide-y divide-neutral-100'}>
        {history.map(item => (
          <li key={item.title} className={'flex items-center gap-3 px-4 py-3'}>
            <span className={'min-w-0 flex-1'}>
              <span className={'block truncate text-ui font-semibold text-neutral-900'}>{item.title}</span>
              <span className={'block text-label tabular-nums text-neutral-500'}>{item.date}</span>
            </span>
            <StatusPill>{item.state}</StatusPill>
          </li>
        ))}
      </ul>
    </UICard>
  );
}

const products = [
  {icon: Megaphone, label: 'Campaign', title: 'December update'},
  {icon: Workflow, label: 'Workflow', title: 'Onboarding'},
  {icon: Inbox, label: 'Inbound', title: 'support@acme.com'},
];

/** The rest of Plunk, sending through the same SES setup. */
export function SesProductsPicture() {
  return (
    <UICard className={'divide-y divide-neutral-100'}>
      {products.map(item => (
        <div key={item.label} className={'px-4 py-3'}>
          <SnippetRow icon={item.icon} label={item.label} title={item.title} />
        </div>
      ))}
    </UICard>
  );
}

