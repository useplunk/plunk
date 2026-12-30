import {CalendarClock, Repeat, Webhook, Zap} from 'lucide-react';
import React from 'react';

import {Avatar, SnippetRow, StatusPill, TimeAgo, UICard} from './fragments';

/**
 * Transactional email as the dashboard and request log show it: the request
 * that went in, what happened to the message, and the events that came back.
 * Shared by the transactional feature page and the email API guide.
 */

/** The send request as a request log shows it. */
export function RequestCard({className = ''}: {className?: string}) {
  const fields = [
    {label: 'To', value: 'ana@acme.com'},
    {label: 'From', value: 'Acme <hello@acme.com>'},
    {label: 'Subject', value: 'Reset your password'},
  ];

  return (
    <UICard className={`p-4 ${className}`}>
      <div className={'flex items-center justify-between gap-3'}>
        <div className={'flex min-w-0 items-center gap-2'}>
          <span className={'rounded-md bg-neutral-100 px-1.5 py-0.5 text-label font-semibold text-neutral-700'}>POST</span>
          <span className={'truncate font-code text-ui text-neutral-900'}>/v1/send</span>
        </div>
        <StatusPill tone={'ok'}>200 OK</StatusPill>
      </div>
      <dl className={'mt-4 flex flex-col gap-2.5 border-t border-neutral-100 pt-4'}>
        {fields.map(f => (
          <div key={f.label} className={'flex items-center justify-between gap-4'}>
            <dt className={'text-ui text-neutral-500'}>{f.label}</dt>
            <dd className={'truncate text-ui font-medium text-neutral-900'}>{f.value}</dd>
          </div>
        ))}
      </dl>
    </UICard>
  );
}

/** What happened to that message, newest at the bottom. */
export function DeliveryTimeline({className = ''}: {className?: string}) {
  const steps: {label: string; tone: 'neutral' | 'ok'; time: string}[] = [
    {label: 'Sent', tone: 'neutral', time: '09:41:02'},
    {label: 'Delivered', tone: 'ok', time: '09:41:03'},
    {label: 'Opened', tone: 'neutral', time: '09:42:18'},
  ];

  return (
    <UICard className={`p-4 ${className}`}>
      <p className={'text-ui font-semibold text-neutral-900'}>Reset your password</p>
      <p className={'mt-0.5 text-label text-neutral-500'}>To ana@acme.com</p>
      <ol className={'mt-4 flex flex-col gap-3 border-t border-neutral-100 pt-4'}>
        {steps.map(s => (
          <li key={s.label} className={'flex items-center justify-between gap-3'}>
            <StatusPill tone={s.tone}>{s.label}</StatusPill>
            <TimeAgo>{s.time}</TimeAgo>
          </li>
        ))}
      </ol>
    </UICard>
  );
}

/** Events as they arrive on a webhook endpoint. */
export function EventList({className = 'w-full max-w-md', limit}: {className?: string; limit?: number}) {
  const events: {event: string; tone: 'neutral' | 'ok' | 'warn' | 'err'; recipient: string; time: string}[] = [
    {event: 'Delivered', tone: 'ok', recipient: 'ana@acme.com', time: 'now'},
    {event: 'Clicked', tone: 'neutral', recipient: 'tom@northwind.io', time: '1m'},
    {event: 'Opened', tone: 'neutral', recipient: 'tom@northwind.io', time: '2m'},
    {event: 'Bounced', tone: 'err', recipient: 'old@contoso.com', time: '4m'},
    {event: 'Complained', tone: 'warn', recipient: 'mia@fabrikam.com', time: '9m'},
  ];

  return (
    <UICard className={`divide-y divide-neutral-100 ${className}`}>
      {events.slice(0, limit).map(e => (
        <div key={`${e.event}-${e.recipient}`} className={'flex items-center gap-3 px-4 py-3'}>
          <div className={'min-w-0 flex-1'}>
            <p className={'truncate text-ui font-semibold text-neutral-900'}>{e.recipient}</p>
            <p className={'truncate text-label text-neutral-500'}>Welcome to Acme</p>
          </div>
          <StatusPill tone={e.tone}>{e.event}</StatusPill>
          <TimeAgo>{e.time}</TimeAgo>
        </div>
      ))}
    </UICard>
  );
}

const request = [
  {key: 'to', value: '"ana@acme.com"'},
  {key: 'template', value: '"9f1c2e7a-…"'},
];

const record: {label: string; tone: 'neutral' | 'ok'; time: string}[] = [
  {label: 'Sent', tone: 'neutral', time: '09:41:02'},
  {label: 'Delivered', tone: 'ok', time: '09:41:03'},
  {label: 'Opened', tone: 'neutral', time: '09:42:18'},
];

/**
 * The hero: the send request, the email it produced, and that email's record
 * on a card at its edge. Side by side from lg, stacked below; the record card
 * sits on the email's empty foot, below the button; below sm it follows the email.
 */
export function TransactionalHeroPicture({
  source,
  email = {subject: 'Reset your password', body: 'Hi Ana, use the button below to choose a new one.', button: 'Choose a new password'},
}: {
  /** The code that sends; the generic API request when left out. */
  source?: React.ReactNode;
  /** The email that code produces, so the two sides of the picture agree. */
  email?: {subject: string; body: string; button?: string};
}) {
  return (
    <div className={'flex flex-col items-center gap-6 px-5 py-12 sm:px-12 sm:py-20 lg:flex-row lg:justify-center lg:gap-0'}>
      {source ?? (
        <UICard className={'w-full max-w-md overflow-hidden lg:flex-shrink-0'}>
          <div className={'flex items-center gap-2 border-b border-neutral-200 bg-neutral-50 px-4 py-2.5'}>
            <span className={'font-code text-label font-semibold text-neutral-900'}>POST</span>
            <span className={'font-code text-label text-neutral-500'}>/v1/send</span>
          </div>
          <pre className={'overflow-hidden px-4 py-5 font-code text-label leading-relaxed text-neutral-900 sm:px-5 sm:text-ui'}>
            {'{\n'}
            {request.map(line => (
              <span key={line.key}>
                {'  '}
                <span className={'text-neutral-500'}>&quot;{line.key}&quot;:</span> {line.value},{'\n'}
              </span>
            ))}
            {'  '}
            <span className={'text-neutral-500'}>&quot;data&quot;:</span> {'{'}
            <span className={'text-neutral-500'}>&quot;firstName&quot;:</span> &quot;Ana&quot;{'}\n}'}
          </pre>
        </UICard>
      )}

      <span aria-hidden className={'h-6 w-px bg-neutral-300 lg:h-px lg:w-16 lg:flex-shrink-0'} />

      <div className={'relative w-full max-w-sm lg:flex-shrink-0'}>
        <div className={'always-light rounded-xl border border-neutral-200 bg-white px-6 pb-6 pt-6 shadow-lg sm:pb-16'}>
          <p className={'font-display text-lead font-bold text-neutral-900'}>{email.subject}</p>
          <p className={'mt-3 text-ui text-neutral-700'}>{email.body}</p>
          {email.button && (
            <span className={'mt-5 inline-block rounded-lg bg-neutral-900 px-4 py-2.5 text-ui font-semibold text-white'}>
              {email.button}
            </span>
          )}
        </div>
        <UICard
          className={
            'mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 shadow-lg sm:absolute sm:-bottom-6 sm:-right-12 sm:mt-0 sm:flex-nowrap sm:whitespace-nowrap'
          }
        >
          {record.map(step => (
            <span key={step.label} className={'flex items-center gap-2'}>
              <StatusPill tone={step.tone}>{step.label}</StatusPill>
              <span className={'text-label tabular-nums text-neutral-500'}>{step.time}</span>
            </span>
          ))}
        </UICard>
      </div>
    </div>
  );
}

/**
 * The send-email guides' hero: the framework's own file, cut off where it
 * fades, and the welcome email every example sends (content/frameworks.ts).
 */
export function FrameworkHeroPicture({file, code}: {file: string; code: string}) {
  return (
    <TransactionalHeroPicture
      source={
        <UICard className={'w-full max-w-md overflow-hidden lg:flex-shrink-0'}>
          <div className={'border-b border-neutral-200 bg-neutral-50 px-4 py-2.5 font-code text-label text-neutral-600'}>
            {file}
          </div>
          {/* Long files are cut at a fixed height and fade; short ones show whole. */}
          <pre
            className={`max-h-64 overflow-hidden px-4 py-4 font-code text-label leading-relaxed text-neutral-900 sm:px-5 ${
              code.split('\n').length > 12 ? '[mask-image:linear-gradient(to_bottom,#000_70%,transparent)]' : ''
            }`}
          >
            {code}
          </pre>
        </UICard>
      }
      email={{subject: 'Welcome to Acme', body: 'Thanks for signing up.'}}
    />
  );
}

/** One email's record: each step with its time. */
export function TransactionalRecordPicture() {
  return <DeliveryTimeline className={'w-full'} />;
}

/** The same request sent twice: the retry goes nowhere. */
export function TransactionalRetryPicture() {
  const attempts = [
    {label: 'First request', result: 'Sent', tone: 'ok' as const},
    {label: 'Retry after a timeout', result: 'Not sent again', tone: 'neutral' as const},
  ];

  return (
    <UICard>
      <ul className={'divide-y divide-neutral-100'}>
        {attempts.map(a => (
          <li key={a.label} className={'flex items-center justify-between gap-4 px-4 py-3'}>
            <span className={'truncate text-ui text-neutral-700'}>{a.label}</span>
            <StatusPill tone={a.tone}>{a.result}</StatusPill>
          </li>
        ))}
      </ul>
    </UICard>
  );
}

/**
 * A scheduled email and a throttled one. Throttled repeats leave no record
 * (Actions.ts), so the picture names the rule rather than counting skips.
 */
export function TransactionalLaterPicture() {
  return (
    <UICard className={'divide-y divide-neutral-100'}>
      <div className={'px-4 py-3'}>
        <SnippetRow
          icon={CalendarClock}
          label={'Fri 09:00'}
          title={'Your trial ends tomorrow'}
          trailing={<StatusPill>Scheduled</StatusPill>}
        />
      </div>
      <div className={'px-4 py-3'}>
        <SnippetRow
          icon={Repeat}
          label={'Per contact'}
          title={'Usage warning'}
          trailing={<StatusPill>Once a day</StatusPill>}
        />
      </div>
    </UICard>
  );
}

/** A bounce, handed to your own API by a workflow's webhook step. */
export function TransactionalBouncePicture() {
  return (
    <div className={'flex w-full flex-col items-center'}>
      <UICard className={'w-full px-4 py-3'}>
        <SnippetRow icon={Zap} label={'When this happens'} title={'email.bounce'} />
      </UICard>
      <span aria-hidden className={'h-5 w-px bg-neutral-300'} />
      <UICard className={'w-full px-4 py-3'}>
        <SnippetRow
          icon={Webhook}
          label={'Webhook · POST'}
          title={'api.acme.com/bounces'}
          trailing={<StatusPill tone={'ok'}>200</StatusPill>}
        />
      </UICard>
    </div>
  );
}

/** One unsubscribed contact: the reset still arrives, the newsletter doesn't. */
export function TransactionalUnsubscribedPicture() {
  const sends = [
    {title: 'Password reset', kind: 'Transactional', result: 'Delivered', tone: 'ok' as const},
    {title: 'December update', kind: 'Marketing', result: 'Not sent', tone: 'neutral' as const},
  ];

  return (
    <UICard>
      <div className={'px-4 py-3'}>
        <SnippetRow
          leading={<Avatar name={'Lena Hoffmann'} />}
          label={'lena@hoffmann.de'}
          labelPosition={'below'}
          title={'Lena Hoffmann'}
          trailing={<StatusPill>Unsubscribed</StatusPill>}
        />
      </div>
      <ul className={'divide-y divide-neutral-100 border-t border-neutral-100'}>
        {sends.map(send => (
          <li key={send.title} className={'flex items-center gap-3 px-4 py-3'}>
            <span className={'min-w-0 flex-1'}>
              <span className={'block truncate text-ui font-semibold text-neutral-900'}>{send.title}</span>
              <span className={'block text-label text-neutral-500'}>{send.kind}</span>
            </span>
            <StatusPill tone={send.tone}>{send.result}</StatusPill>
          </li>
        ))}
      </ul>
    </UICard>
  );
}
