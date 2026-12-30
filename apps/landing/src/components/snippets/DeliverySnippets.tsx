import {ArrowRight, Building2, CalendarClock, Siren, Timer} from 'lucide-react';
import React from 'react';

import {ChoiceList, SnippetRow, StatusPill, UICard} from './fragments';

/**
 * Throttled and scheduled transactional email (`delivery` on POST /v1/send).
 * ThrottleFragment is the changelog's; the rest are the scheduling page's.
 */

/** One recipient's sends of one throttled notification, as the request log lists them. */
export function ThrottleFragment({className = 'w-full max-w-xs'}: {className?: string}) {
  const attempts: {time: string; result: string; tone: 'ok' | 'neutral'}[] = [
    {time: 'Mon 09:12', result: 'Sent', tone: 'ok'},
    {time: 'Mon 09:40', result: 'Throttled', tone: 'neutral'},
    {time: 'Mon 16:05', result: 'Throttled', tone: 'neutral'},
    {time: 'Tue 09:15', result: 'Sent', tone: 'ok'},
  ];

  return (
    <UICard className={className}>
      <div className={'p-4'}>
        <SnippetRow icon={Timer} label={'Throttle, 24h'} title={'Usage warning to ana@acme.com'} />
      </div>
      <ul className={'divide-y divide-neutral-100 border-t border-neutral-100'}>
        {attempts.map(a => (
          <li key={a.time} className={'flex items-center justify-between gap-4 px-4 py-2.5'}>
            <span className={'text-ui text-neutral-700'}>{a.time}</span>
            <StatusPill tone={a.tone}>{a.result}</StatusPill>
          </li>
        ))}
      </ul>
    </UICard>
  );
}

const call = [
  {key: 'to', value: '"ana@acme.com"'},
  {key: 'template', value: '"9c4d5e1f-…"'},
];

const answers: {time: string; status: string; tone: 'ok' | 'neutral'; note?: string}[] = [
  {time: '09:12', status: 'Sent', tone: 'ok'},
  {time: '14:30', status: 'Throttled', tone: 'neutral', note: 'Next at 09:12 tomorrow'},
  {time: '18:05', status: 'Throttled', tone: 'neutral'},
];

/**
 * The hero: the send call with a 24h throttle, and what three of a day's calls
 * returned. "Throttled" with its next time is the API's own answer
 * (`status`, `nextAllowedAt`); nothing here is an error.
 */
export function SchedulingHeroPicture() {
  return (
    <div className={'flex flex-col items-center gap-6 px-5 py-12 sm:px-12 sm:py-20 lg:flex-row lg:justify-center lg:gap-0'}>
      <UICard className={'w-full max-w-md overflow-hidden lg:flex-shrink-0'}>
        <div className={'flex items-center gap-2 border-b border-neutral-200 bg-neutral-50 px-4 py-2.5'}>
          <span className={'font-code text-label font-semibold text-neutral-900'}>POST</span>
          <span className={'font-code text-label text-neutral-500'}>/v1/send</span>
        </div>
        <pre className={'overflow-hidden px-4 py-5 font-code text-label leading-relaxed text-neutral-900 sm:px-5 sm:text-ui'}>
          {'{\n'}
          {call.map(line => (
            <span key={line.key}>
              {'  '}
              <span className={'text-neutral-500'}>&quot;{line.key}&quot;:</span> {line.value},{'\n'}
            </span>
          ))}
          {'  '}
          <span className={'text-neutral-500'}>&quot;delivery&quot;:</span> {'{'}
          <span className={'text-neutral-500'}>&quot;throttle&quot;:</span> &quot;24h&quot;{'}\n}'}
        </pre>
      </UICard>

      <span aria-hidden className={'h-6 w-px bg-neutral-300 lg:h-px lg:w-16 lg:flex-shrink-0'} />

      <UICard className={'w-full max-w-sm lg:flex-shrink-0'}>
        <p className={'px-5 pb-1 pt-4 text-label text-neutral-500'}>Today</p>
        <ul className={'divide-y divide-neutral-100'}>
          {answers.map(answer => (
            <li key={answer.time} className={'flex items-center gap-4 px-5 py-3.5'}>
              <span className={'min-w-0 flex-1'}>
                <span className={'block text-ui tabular-nums text-neutral-700'}>{answer.time}</span>
                {answer.note && <span className={'block text-label text-neutral-500'}>{answer.note}</span>}
              </span>
              <StatusPill tone={answer.tone}>{answer.status}</StatusPill>
            </li>
          ))}
        </ul>
      </UICard>
    </div>
  );
}

/** One email held for a set time. Fri 15 Jan 2027 is a Friday. */
export function ScheduleHoldPicture() {
  return (
    <UICard className={'px-4 py-3'}>
      <SnippetRow
        icon={CalendarClock}
        label={'Fri 15 Jan, 09:00'}
        title={'Your trial ends Friday'}
        trailing={<StatusPill>Scheduled</StatusPill>}
      />
    </UICard>
  );
}

/** A scheduled email moved a day later. Tue 12 and Wed 13 Jan 2027. */
export function ScheduleMovePicture() {
  return (
    <UICard className={'flex items-center justify-between gap-3 px-4 py-4'}>
      <span className={'text-ui tabular-nums text-neutral-400 line-through'}>Tue 12 Jan, 09:00</span>
      <ArrowRight className={'h-4 w-4 flex-shrink-0 text-neutral-400'} strokeWidth={1.75} aria-hidden />
      <span className={'text-ui font-semibold tabular-nums text-neutral-900'}>Wed 13 Jan, 09:00</span>
    </UICard>
  );
}

/**
 * A day of calls from your app's side and what it cost. Plunk stores nothing
 * for a throttled call, so the call count is your app's, not a Plunk screen.
 */
export function ScheduleSkippedPicture() {
  const lines = [
    {label: 'Calls from your app', value: '148'},
    {label: 'Emails sent', value: '1'},
    {label: 'Billed', value: '€0.001'},
  ];

  return (
    <UICard>
      <dl className={'divide-y divide-neutral-100'}>
        {lines.map(line => (
          <div key={line.label} className={'flex items-baseline justify-between gap-4 px-4 py-3'}>
            <dt className={'text-ui text-neutral-600'}>{line.label}</dt>
            <dd className={'text-ui font-semibold tabular-nums text-neutral-900'}>{line.value}</dd>
          </div>
        ))}
      </dl>
    </UICard>
  );
}

/** The two ways to widen a throttle: a key, and the whole project. */
export function ScheduleScopePicture() {
  return (
    <UICard className={'divide-y divide-neutral-100'}>
      <div className={'px-4 py-3'}>
        <SnippetRow icon={Building2} label={'Once a day, per organisation'} title={'Usage warning'} />
      </div>
      <div className={'px-4 py-3'}>
        <SnippetRow icon={Siren} label={'Once an hour, for the whole project'} title={'Outage alert to on-call'} />
      </div>
    </UICard>
  );
}

/** A workflow's "Who can enter" setting with the period rule picked. */
export function ScheduleWorkflowPicture() {
  return (
    <ChoiceList
      options={[
        {title: 'Once per contact'},
        {title: 'Every time the event fires'},
        {title: 'At most once per period', detail: 'Every 24 hours', selected: true},
      ]}
    />
  );
}
