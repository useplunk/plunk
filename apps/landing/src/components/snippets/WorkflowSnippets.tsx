import {ArrowRight, Clock, Hourglass, Layers, LogOut, Mail, Split, Webhook, Zap} from 'lucide-react';
import React from 'react';

import {Avatar, SnippetRow, StatusPill, TimeAgo, UICard} from './fragments';

/**
 * Pictures of workflows, drawn from the builder's step types (trigger, send
 * email, delay, wait for event, condition, exit, webhook). A condition reads
 * contact fields and event data, never opens, so no picture branches on one.
 * No string appears in two pictures.
 */

function Line() {
  return <span aria-hidden className={'mx-auto block h-5 w-px bg-neutral-300'} />;
}

/** The line between steps: across on wide stages, down on narrow ones. */
function Connector() {
  return (
    <span
      aria-hidden
      className={'mx-auto h-6 w-px flex-shrink-0 bg-neutral-300 lg:mx-0 lg:h-px lg:w-auto lg:min-w-6 lg:flex-1'}
    />
  );
}

/**
 * The hero: the event from the app, the email, the wait with one contact in
 * it, and a branch on the contact's plan, on the builder's canvas. Every step
 * is a real step type.
 */
export function WorkflowHeroPicture() {
  return (
    // The dot grid is the builder's own canvas (WorkflowBuilder's <Background gap={16}>).
    <div
      className={
        'bg-[radial-gradient(circle,var(--tw-dot)_1px,transparent_1px)] px-5 py-14 [--tw-dot:var(--color-neutral-300)] dark:[--tw-dot:var(--color-neutral-200)] [background-size:16px_16px] sm:px-12 sm:py-24'
      }
    >
      <div className={'mx-auto flex max-w-sm flex-col lg:max-w-5xl lg:flex-row lg:items-center'}>
        <UICard className={'px-4 py-3 lg:flex-shrink-0'}>
          <SnippetRow icon={Zap} label={'Your app sends'} title={'trial.started'} />
        </UICard>
        <Connector />
        <UICard className={'px-4 py-3 lg:flex-shrink-0'}>
          <SnippetRow icon={Mail} label={'Send email'} title={'Your trial has started'} />
        </UICard>
        <Connector />
        <UICard className={'mx-auto inline-flex items-center gap-2.5 py-2.5 pl-3 pr-4 lg:mx-0 lg:flex-shrink-0'}>
          <Clock className={'h-4 w-4 text-neutral-500'} strokeWidth={1.75} aria-hidden />
          <span className={'whitespace-nowrap text-ui font-semibold text-neutral-900'}>Wait 10 days</span>
        </UICard>
        <Connector />
        <UICard className={'p-4 lg:flex-shrink-0'}>
          <SnippetRow icon={Split} label={'Condition'} title={'Plan is Pro?'} />
          <div className={'mt-3 flex flex-col gap-2 border-t border-neutral-100 pt-3'}>
            {[
              {answer: 'Yes', next: 'Exit'},
              {answer: 'No', next: 'Send “4 days left”'},
            ].map(path => (
              <div key={path.answer} className={'flex items-center gap-2 whitespace-nowrap text-ui text-neutral-700'}>
                <StatusPill>{path.answer}</StatusPill>
                <ArrowRight className={'h-3.5 w-3.5 text-neutral-400'} strokeWidth={1.75} aria-hidden />
                {path.next}
              </div>
            ))}
          </div>
        </UICard>
      </div>
    </div>
  );
}

/** The event that starts it, as it arrives for one contact. */
export function WorkflowEventPicture() {
  return (
    <UICard className={'p-4'}>
      <p className={'font-code text-lead text-neutral-900'}>signup.completed</p>
      <div className={'mt-4 border-t border-neutral-100 pt-4'}>
        <SnippetRow
          leading={<Avatar name={'Tom Bakker'} />}
          title={'Tom Bakker'}
          label={'Started “Onboarding”'}
          labelPosition={'below'}
          trailing={<TimeAgo>just now</TimeAgo>}
        />
      </div>
    </UICard>
  );
}

/** A wait that ends the sequence when the contact upgrades. */
export function WorkflowExitPicture() {
  return (
    <div className={'flex flex-col'}>
      <UICard className={'px-3 py-2.5'}>
        <SnippetRow icon={Hourglass} label={'Wait for event, up to 7 days'} title={'upgrade.completed'} />
      </UICard>
      <Line />
      <UICard className={'inline-flex items-center gap-2.5 self-center py-2.5 pl-3 pr-4'}>
        <LogOut className={'h-4 w-4 text-neutral-500'} strokeWidth={1.75} aria-hidden />
        <span className={'whitespace-nowrap text-ui font-semibold text-neutral-900'}>Exit</span>
      </UICard>
    </div>
  );
}

/** A webhook step and the answer it got. */
export function WorkflowWebhookPicture() {
  return (
    <UICard className={'px-3 py-2.5'}>
      <SnippetRow
        icon={Webhook}
        label={'Webhook · POST'}
        title={'api.acme.com/crm'}
        trailing={<StatusPill tone={'ok'}>200</StatusPill>}
      />
    </UICard>
  );
}

const runs = [
  {name: 'Ana Ruiz', step: 'Send “Tips for week one”', status: 'Running', tone: 'ok' as const},
  {name: 'Max Weber', step: 'Wait 2 days', status: 'Waiting', tone: 'neutral' as const},
  {name: 'Priya Nair', step: 'Exit', status: 'Completed', tone: 'neutral' as const},
];

/** The executions view: each contact, the step they are on, and their state. */
export function WorkflowRunsPicture() {
  return (
    <UICard className={'divide-y divide-neutral-100'}>
      {runs.map(run => (
        <div key={run.name} className={'flex items-center gap-3 px-4 py-3'}>
          <Avatar name={run.name} />
          <div className={'min-w-0 flex-1'}>
            <p className={'truncate text-ui font-semibold text-neutral-900'}>{run.name}</p>
            <p className={'truncate text-label text-neutral-500'}>{run.step}</p>
          </div>
          <StatusPill tone={run.tone}>{run.status}</StatusPill>
        </div>
      ))}
    </UICard>
  );
}

/** A workflow that starts when a contact starts matching a segment. */
export function WorkflowSegmentPicture() {
  return (
    <div className={'flex flex-col'}>
      <UICard className={'px-3 py-2.5'}>
        <SnippetRow icon={Layers} label={'When a contact joins'} title={'Inactive for 30 days'} />
      </UICard>
      <Line />
      <UICard className={'px-3 py-2.5'}>
        <SnippetRow icon={Mail} label={'Send email'} title={'Your projects are still here'} />
      </UICard>
    </div>
  );
}
