import React from 'react';

import {Avatar, ChoiceList, StatusPill, TimeAgo, UICard} from './fragments';

/**
 * Pictures of campaigns: one send's result, the audience choice (everyone, a
 * segment, a filter), the scheduled time and the footer Plunk adds. The
 * footer's words are the product's own (packages/shared i18n "email.footer").
 * No string appears in two pictures.
 */

const shipped = [
  {title: 'Shared inboxes', line: 'Invite your team and answer together.'},
  {title: 'Faster search', line: 'Results as you type, across every project.'},
  {title: 'Dark mode', line: 'It follows your system setting.'},
];

/** One result as a labelled bar: the share filled, the figure beside it. */
function ResultBar({value, label}: {value: number; label: string}) {
  return (
    <div>
      <div className={'flex items-baseline justify-between gap-3 text-ui'}>
        <span className={'text-neutral-600'}>{label}</span>
        <span className={'font-semibold tabular-nums text-neutral-900'}>{value}%</span>
      </div>
      <div className={'mt-1.5 h-1.5 rounded-full bg-neutral-100'}>
        <div className={'h-full rounded-full bg-neutral-900'} style={{width: `${value}%`}} />
      </div>
    </div>
  );
}

/**
 * The hero: the campaign email itself, running off the stage's foot, with its
 * result on a card straddling the email's right edge from lg (laid over the
 * email's foot below lg). The figures are this example send's, labelled with
 * its subject, not a claim about Plunk.
 */
export function CampaignHeroPicture() {
  return (
    <div className={'relative h-[32rem] px-5 pt-10 sm:h-[36rem] sm:px-12 sm:pt-14'}>
      <div className={'relative mx-auto w-full max-w-[34rem] lg:mx-0 lg:ml-[16%]'}>
        <div
          className={
            'always-light rounded-t-xl border border-b-0 border-neutral-200 bg-white px-7 pb-24 pt-7 shadow-fragment sm:px-10 sm:pt-9'
          }
        >
          <p className={'font-display text-lead font-extrabold tracking-[-0.02em] text-neutral-900'}>Acme</p>
          <p className={'mt-7 font-display text-h3 font-bold tracking-[-0.01em] text-neutral-900'}>What’s new in November</p>
          <p className={'mt-3 text-body text-neutral-700'}>Three things shipped this month.</p>
          {/* Below sm the result card covers this part of the email, so it isn't drawn. */}
          <ul className={'mt-6 hidden space-y-5 border-t border-neutral-100 pt-6 sm:block'}>
            {shipped.map(item => (
              <li key={item.title} className={'flex gap-3'}>
                <span aria-hidden className={'mt-2 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-neutral-900'} />
                <span>
                  <span className={'block text-ui font-semibold text-neutral-900'}>{item.title}</span>
                  <span className={'block text-ui text-neutral-600'}>{item.line}</span>
                </span>
              </li>
            ))}
          </ul>
          <span className={'mt-8 hidden rounded-lg bg-neutral-900 px-4 py-2.5 text-ui font-semibold text-white sm:inline-block'}>
            See what’s new
          </span>
        </div>

        <UICard
          className={
            'absolute inset-x-0 top-56 p-5 shadow-lg sm:inset-x-auto sm:-right-8 sm:top-auto sm:bottom-[-4rem] sm:w-72 lg:bottom-auto lg:left-full lg:right-auto lg:top-24 lg:-translate-x-16 lg:p-6'
          }
        >
          <p className={'text-label tabular-nums text-neutral-500'}>Sent to 12,480 contacts · Tue 1 Dec</p>
          <div className={'mt-3 flex items-baseline gap-3 lg:block'}>
            <p
              className={
                'font-display text-display font-extrabold leading-none tracking-[-0.04em] tabular-nums text-neutral-900'
              }
            >
              41%
            </p>
            <p className={'text-lead text-neutral-600 lg:mt-2'}>opened it</p>
          </div>
          <div className={'mt-5 space-y-3 border-t border-neutral-100 pt-4'}>
            <ResultBar value={9} label={'Clicked'} />
            <ResultBar value={98} label={'Delivered'} />
          </div>
        </UICard>
      </div>
    </div>
  );
}

const audiences = [
  {title: 'Everyone', detail: 'All subscribed contacts'},
  {title: 'Pro, active', detail: 'Segment · 2,455 contacts', selected: true},
  {title: 'A filter', detail: 'For this send only'},
];

/** The audience choice with a segment picked. */
export function CampaignAudiencePicture() {
  return <ChoiceList options={audiences} />;
}

/** The send time, set in type rather than as another card. */
export function CampaignSchedulePicture() {
  return (
    <div>
      <p className={'font-display text-[2rem] font-bold leading-[1.15] tracking-[-0.02em] text-neutral-900'}>
        Tuesday 12 January, <span className={'whitespace-nowrap'}>10:00</span>
      </p>
    </div>
  );
}

/** The foot of a campaign email, with the footer Plunk adds. Light in both themes, like an email. */
export function CampaignFooterPicture() {
  return (
    <div className={'always-light rounded-t-xl border border-b-0 border-neutral-200 bg-white px-6 pb-10 pt-6 shadow-fragment'}>
      <span aria-hidden className={'block h-2.5 w-[70%] rounded-full bg-neutral-100'} />
      <span aria-hidden className={'mt-3 block h-2.5 w-[52%] rounded-full bg-neutral-100'} />
      <p className={'mt-8 border-t border-neutral-100 pt-5 text-label leading-relaxed text-neutral-500'}>
        You received this email because you agreed to receive emails from Acme. If you no longer wish to receive
        emails like this, please <span className={'text-neutral-900 underline underline-offset-2'}>update your preferences</span>.
      </p>
    </div>
  );
}

const losses = [
  {count: '25', label: 'unsubscribed'},
  {count: '14', label: 'bounced'},
  {count: '2', label: 'marked as spam'},
];

const unsubscribed = [
  {name: 'Lena Hoffmann', when: '2h'},
  {name: 'Marco Silva', when: '5h'},
];

/** The same send's losses, each a count with the people behind it. */
export function CampaignLossPicture() {
  return (
    <UICard className={'overflow-hidden'}>
      <div className={'grid grid-cols-3 divide-x divide-neutral-100'}>
        {losses.map(loss => (
          <div key={loss.label} className={'min-w-0 px-3 py-4 sm:px-4'}>
            <p className={'font-display text-h3 font-bold tabular-nums text-neutral-900'}>{loss.count}</p>
            <p className={'mt-1 text-label leading-snug text-neutral-500'}>{loss.label}</p>
          </div>
        ))}
      </div>
      <p className={'border-t border-neutral-100 px-4 pb-1 pt-3 text-label text-neutral-500'}>Unsubscribed</p>
      <ul className={'divide-y divide-neutral-100'}>
        {unsubscribed.map(person => (
          <li key={person.name} className={'flex items-center gap-3 px-4 py-3'}>
            <Avatar name={person.name} />
            <span className={'min-w-0 flex-1 truncate text-ui font-semibold text-neutral-900'}>{person.name}</span>
            <TimeAgo>{person.when}</TimeAgo>
          </li>
        ))}
      </ul>
    </UICard>
  );
}

const stats = [
  {key: 'sentCount', value: '12480'},
  {key: 'openedCount', value: '5117'},
  {key: 'clickedCount', value: '1123'},
  {key: 'unsubscribedCount', value: '25'},
];

/**
 * Reading a campaign's results back: the request and the figures it returns.
 * Field names are CampaignService.getStats'; the values are the hero's send.
 */
export function CampaignApiPicture() {
  return (
    <UICard className={'overflow-hidden'}>
      <div className={'flex items-center gap-2 border-b border-neutral-200 bg-neutral-50 px-4 py-2.5 font-code text-label'}>
        <span className={'font-semibold text-neutral-900'}>GET</span>
        <span className={'truncate text-neutral-500'}>/campaigns/:id/stats</span>
        <span className={'ml-auto'}>
          <StatusPill tone={'ok'}>200</StatusPill>
        </span>
      </div>
      <dl className={'space-y-1.5 px-4 py-4 font-code text-label sm:px-5 sm:text-ui'}>
        {stats.map(stat => (
          <div key={stat.key} className={'flex justify-between gap-4 whitespace-nowrap'}>
            <dt className={'text-neutral-500'}>{stat.key}</dt>
            <dd className={'tabular-nums text-neutral-900'}>{stat.value}</dd>
          </div>
        ))}
      </dl>
    </UICard>
  );
}
