import {Check, Workflow} from 'lucide-react';
import React from 'react';

import {Avatar, ChoiceList, SnippetRow, StatusPill, TimeAgo, UICard} from './fragments';

/**
 * Pictures of segments (segments.mdx, segment-filters.mdx): a dynamic segment
 * as the builder shows it, what it is used for, and a static list. Workflow
 * conditions cannot read segment membership, so no picture branches on one;
 * joining or leaving a tracked segment is what starts a workflow.
 */

/** One filter condition: the field, how it compares, and the value. */
function Condition({field, op, value}: {field: string; op: string; value: string}) {
  return (
    <div className={'flex min-w-0 flex-wrap items-baseline gap-x-1.5 rounded-lg bg-neutral-50 px-3 py-2.5 text-ui'}>
      <span className={'font-semibold text-neutral-900'}>{field}</span>
      <span className={'text-neutral-500'}>{op}</span>
      <span className={'font-semibold text-neutral-900'}>{value}</span>
    </div>
  );
}

/** The word between two conditions. */
function Join({children}: {children: string}) {
  return <span className={'px-3 text-label font-semibold uppercase tracking-wide text-neutral-500'}>{children}</span>;
}

const contacts = [
  {name: 'Tom Bakker', plan: 'Pro', opened: '41 days ago', match: true},
  {name: 'Ana Ruiz', plan: 'Pro', opened: '2 days ago', match: false},
  {name: 'Priya Nair', plan: 'Pro', opened: '33 days ago', match: true},
  {name: 'Lena Hoffmann', plan: 'Free', opened: '64 days ago', match: false},
  {name: 'Max Weber', plan: 'Pro', opened: '58 days ago', match: true},
  {name: 'Marco Silva', plan: 'Free', opened: '5 days ago', match: false},
  {name: 'Sofia Rossi', plan: 'Pro', opened: '36 days ago', match: true},
];

/**
 * The hero: your contacts with the segment's two conditions applied. The
 * people who match stay in full ink, checked at the row's start; the rest fall back, so the
 * group reads out of the whole list. The count sits on a card at the table's
 * top-right corner from lg, over the empty end of the Last opened column (in the filter bar below lg), and the table fades out at the
 * stage's foot.
 */
export function SegmentHeroPicture() {
  return (
    <div
      className={
        'relative h-[30rem] px-5 pt-10 [mask-image:linear-gradient(to_bottom,#000_80%,transparent)] sm:h-[34rem] sm:px-12 sm:pt-14'
      }
    >
      <UICard className={'w-full overflow-hidden lg:ml-[6%] lg:w-[48rem]'}>
        <div className={'flex flex-col items-start gap-2 border-b border-neutral-200 bg-neutral-50 px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center'}>
          <Condition field={'Plan'} op={'is'} value={'Pro'} />
          <Join>and</Join>
          <Condition field={'Opened an email'} op={'not in the last'} value={'30 days'} />
          <span className={'text-label font-semibold tabular-nums text-neutral-900 sm:ml-auto lg:hidden'}>2,455 match</span>
        </div>

        <div
          className={
            'hidden grid-cols-[1rem_1fr_6rem_9rem] gap-4 border-b border-neutral-100 px-5 py-2.5 text-label text-neutral-500 sm:grid'
          }
        >
          <span />
          <span>Name</span>
          <span>Plan</span>
          <span>Last opened</span>
        </div>
        <ul className={'divide-y divide-neutral-100'}>
          {contacts.map(contact => (
            <li
              key={contact.name}
              className={`grid grid-cols-[1rem_1fr] items-center gap-4 px-5 py-3 sm:grid-cols-[1rem_1fr_6rem_9rem] ${
                contact.match ? '' : 'opacity-35'
              }`}
            >
              <span className={'flex w-4 justify-center'}>
                {contact.match && (
                  <Check className={'h-4 w-4 text-neutral-900'} strokeWidth={2.25} aria-label={'In the segment'} />
                )}
              </span>
              <span className={'flex min-w-0 items-center gap-3'}>
                <Avatar name={contact.name} />
                <span className={'min-w-0'}>
                  <span className={'block truncate text-ui font-semibold text-neutral-900'}>{contact.name}</span>
                  <span className={'block truncate text-label text-neutral-500 sm:hidden'}>
                    {contact.plan} · opened {contact.opened}
                  </span>
                </span>
              </span>
              <span className={'hidden text-ui text-neutral-700 sm:block'}>{contact.plan}</span>
              <span className={'hidden text-ui tabular-nums text-neutral-700 sm:block'}>{contact.opened}</span>
            </li>
          ))}
        </ul>
      </UICard>

      <UICard className={'absolute left-[calc(6%+48rem)] top-8 hidden w-52 p-5 shadow-lg sm:top-10 lg:block'}>
        <p className={'text-label text-neutral-500'}>Pro, gone quiet</p>
        <p
          className={
            'mt-2 font-display text-h2 font-extrabold leading-none tracking-[-0.03em] tabular-nums text-neutral-900'
          }
        >
          2,455
        </p>
        <p className={'mt-1.5 text-ui text-neutral-600'}>contacts match</p>
      </UICard>
    </div>
  );
}

/** Three kinds of filter: your data, your events, email activity. */
export function SegmentFiltersPicture() {
  return (
    <UICard className={'flex flex-col gap-2 p-3'}>
      <Condition field={'Plan'} op={'is'} value={'Pro'} />
      <Condition field={'signed_up'} op={'in the last'} value={'14 days'} />
      <Condition field={'Opened an email'} op={'not in the last'} value={'30 days'} />
    </UICard>
  );
}

/** A contact joining the segment, and the workflow that started for them. */
export function SegmentEntryPicture() {
  return (
    <div className={'flex w-full flex-col items-center'}>
      <UICard className={'w-full px-4 py-3'}>
        <SnippetRow
          leading={<Avatar name={'Tom Bakker'} />}
          label={'Joined “Pro, gone quiet”'}
          labelPosition={'below'}
          title={'Tom Bakker'}
          trailing={<TimeAgo>now</TimeAgo>}
        />
      </UICard>
      <span aria-hidden className={'h-5 w-px bg-neutral-300'} />
      <UICard className={'w-full px-4 py-3'}>
        <SnippetRow icon={Workflow} label={'Workflow started'} title={'Win-back'} />
      </UICard>
    </div>
  );
}

/** The segment picked as a campaign's audience. */
export function SegmentAudiencePicture() {
  return (
    <ChoiceList
      options={[
        {title: 'Everyone', detail: 'All subscribed contacts'},
        {title: 'Pro, gone quiet', detail: 'Segment · 2,455 contacts', selected: true},
        {title: 'A filter', detail: 'For this send only'},
      ]}
    />
  );
}

/** A condition and a group of two, the way the builder nests them. */
export function SegmentGroupsPicture() {
  return (
    <UICard className={'flex flex-col items-start gap-2 p-3'}>
      <Condition field={'Plan'} op={'is'} value={'Pro'} />
      <Join>and</Join>
      <div className={'flex w-full flex-col items-start gap-2 rounded-xl border border-neutral-200 p-2'}>
        <Condition field={'Opened an email'} op={'in the last'} value={'14 days'} />
        <Join>or</Join>
        <Condition field={'Clicked a link'} op={'in the last'} value={'14 days'} />
      </div>
    </UICard>
  );
}

const testers = [
  {name: 'Ana Ruiz', email: 'ana@ruiz.studio'},
  {name: 'Lena Hoffmann', email: 'lena@hoffmann.de'},
  {name: 'Marco Silva', email: 'marco@silva.pt'},
];

/** A static list, the way the dashboard lists one. */
export function SegmentStaticPicture() {
  return (
    <UICard>
      <div className={'flex items-center justify-between gap-3 px-4 py-3'}>
        <span className={'text-ui font-semibold text-neutral-900'}>Beta testers</span>
        <StatusPill>Static</StatusPill>
      </div>
      <ul className={'divide-y divide-neutral-100 border-t border-neutral-100'}>
        {testers.map(person => (
          <li key={person.name} className={'px-4 py-3'}>
            <SnippetRow leading={<Avatar name={person.name} />} label={person.email} labelPosition={'below'} title={person.name} />
          </li>
        ))}
      </ul>
    </UICard>
  );
}
