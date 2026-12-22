import {
  Bold,
  ChevronDown,
  Code2,
  Eye,
  Heading2,
  Image,
  Italic,
  Link,
  List,
  ListOrdered,
  Variable,
} from 'lucide-react';
import React from 'react';

import {Avatar, StatusPill, UICard} from './fragments';

/**
 * Pictures of the dashboard's email editor (apps/web EmailEditor). Labels,
 * colours and widths are the editor's own: the Visual and HTML buttons, the
 * blue field chips, the field menu's "% of contacts" and the preview's
 * Mobile, Tablet and Desktop widths. No string appears in
 * two pictures.
 */

/** The editor's field chip: blue in the product, so blue here. */
function FieldChip({children}: {children: React.ReactNode}) {
  return (
    <span
      className={
        'rounded-[3px] bg-[#dbeafe] px-1.5 py-0.5 font-code text-[0.9em] text-[#1e40af] dark:bg-[#1e3a8a]/40 dark:text-[#bfdbfe]'
      }
    >
      {children}
    </span>
  );
}

/** The two mode buttons at the top left of the editor, as the product draws them. */
function ModeSwitch({mode}: {mode: 'visual' | 'html'}) {
  const button = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-ui font-medium ${
      active ? 'bg-neutral-900 text-white' : 'text-neutral-600'
    }`;

  return (
    <div className={'flex gap-1'}>
      <span className={button(mode === 'visual')}>
        <Eye className={'h-3.5 w-3.5'} strokeWidth={2} aria-hidden />
        Visual
      </span>
      <span className={button(mode === 'html')}>
        <Code2 className={'h-3.5 w-3.5'} strokeWidth={2} aria-hidden />
        HTML
      </span>
    </div>
  );
}

const toolbar = [Bold, Italic, Heading2, List, ListOrdered, Link, Image, Variable];

const fields = [
  {name: 'firstName', meta: 'text'},
  {name: 'city', meta: 'text · 88% of contacts', selected: true},
  {name: 'plan', meta: 'text · 64% of contacts'},
];

/**
 * The hero: the visual mode mid-sentence with the field menu open under the
 * `{{` just typed, running off the stage's foot, and beside it the email as
 * Ana gets it, with the field filled in. The beside card shows from lg, where
 * it covers only the editor's empty right side.
 */
export function EditorHeroPicture() {
  return (
    <div className={'relative h-[27rem] px-5 pt-8 sm:h-[34rem] sm:px-12 sm:pt-14'}>
      <UICard className={'w-full overflow-hidden lg:w-[46rem]'}>
        <div className={'flex items-center gap-4 border-b border-neutral-200 bg-neutral-50 p-2'}>
          <ModeSwitch mode={'visual'} />
        </div>
        <div className={'flex items-center gap-1 overflow-hidden border-b border-neutral-100 px-3 py-2'} aria-hidden>
          {toolbar.map((Icon, i) => (
            <span key={i} className={'flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md text-neutral-500'}>
              <Icon className={'h-4 w-4'} strokeWidth={1.75} />
            </span>
          ))}
        </div>

        <div className={'px-6 pb-40 pt-7 sm:px-8'}>
          <p className={'font-display text-h3 font-bold tracking-[-0.01em] text-neutral-900'}>Your order has shipped</p>
          <p className={'mt-5 text-body text-neutral-800'}>
            Hi <FieldChip>{'{{firstName}}'}</FieldChip>,
          </p>
          <p className={'mt-3 text-body text-neutral-800'}>
            It’s on its way to <span className={'font-code text-[0.9em] text-neutral-900'}>{'{{'}</span>
            <span aria-hidden className={'ml-px inline-block h-[1.1em] w-px translate-y-[0.2em] bg-neutral-900'} />
          </p>

          {/* The field menu, anchored under the caret as the editor opens it. */}
          <div className={'mt-2 ml-4 w-[17rem] max-w-[calc(100%-1rem)] sm:ml-[7.5rem] sm:w-[19rem]'}>
            <div className={'rounded-lg border border-neutral-200 bg-white p-1 shadow-lg dark:bg-neutral-100'}>
              {fields.map(field => (
                <div
                  key={field.name}
                  className={`flex items-baseline justify-between gap-3 rounded px-2.5 py-2 ${
                    field.selected ? 'bg-neutral-100 dark:bg-neutral-200' : ''
                  }`}
                >
                  <span className={'text-ui text-neutral-900'}>{field.name}</span>
                  <span className={'truncate text-label tabular-nums text-neutral-600'}>{field.meta}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </UICard>

      <div className={'absolute right-12 top-24 hidden w-[20rem] lg:block xl:right-20'}>
        <div className={'always-light rounded-xl border border-neutral-200 bg-white px-6 py-6 shadow-lg'}>
          <p className={'font-display text-lead font-bold text-neutral-900'}>Your order has shipped</p>
          <p className={'mt-4 text-ui text-neutral-800'}>Hi Ana,</p>
          <p className={'mt-2 text-ui text-neutral-800'}>It’s on its way to Lisbon.</p>
          <span aria-hidden className={'mt-5 block h-2 w-[82%] rounded-full bg-neutral-100'} />
          <span aria-hidden className={'mt-2.5 block h-2 w-[64%] rounded-full bg-neutral-100'} />
        </div>
      </div>
    </div>
  );
}

const html = [
  {indent: 0, text: '<table align="center" width="100%">'},
  {indent: 1, text: '<tr>'},
  {indent: 2, text: '<td style="padding:32px">'},
  {indent: 3, text: '<h1>Welcome to Acme</h1>'},
  {indent: 3, text: '<p class="lead">You’re in.</p>'},
  {indent: 3, text: '<a href="https://acme.com/start"'},
  {indent: 4, text: 'class="button">Open Acme</a>'},
  {indent: 2, text: '</td>'},
  {indent: 1, text: '</tr>'},
];

/**
 * Pasted HTML in the HTML mode, as written. It runs past the tile's foot, so
 * the tile crops it like a longer file.
 */
export function EditorHtmlPicture() {
  return (
    <UICard className={'overflow-hidden'}>
      <div className={'border-b border-neutral-200 bg-neutral-50 p-2'}>
        <ModeSwitch mode={'html'} />
      </div>
      <pre className={'overflow-hidden px-5 pb-6 pt-4 font-code text-ui leading-relaxed text-neutral-700'}>
        {html.map(line => (
          <span key={line.text} className={'block whitespace-pre'}>
            {'  '.repeat(line.indent)}
            {line.text}
          </span>
        ))}
      </pre>
    </UICard>
  );
}

/**
 * A copy edit, set in type rather than as another card: the old words struck
 * through, the new ones typed after them, the caret still there.
 */
export function EditorCopyPicture() {
  return (
    <div>
      <p className={'text-label text-neutral-500'}>Password reset</p>
      <p className={'mt-3 font-display text-[2rem] font-bold leading-[1.15] tracking-[-0.02em] text-neutral-900'}>
        This link expires in{' '}
        <span className={'whitespace-nowrap text-neutral-400 line-through decoration-2'}>1 hour</span>{' '}
        <span className={'whitespace-nowrap'}>30 minutes</span>
        <span aria-hidden className={'ml-0.5 inline-block h-[1em] w-0.5 translate-y-[0.15em] bg-neutral-900'} />
      </p>
    </div>
  );
}

/**
 * The preview, filled in for one contact: the email at phone width, with the
 * "Preview as" choice as a chip on its top edge. The email stays light in
 * dark mode, as the product's preview does.
 */
export function EditorPreviewPicture() {
  return (
    <div className={'relative mx-auto w-full max-w-[20rem] pt-5'}>
      <UICard className={'absolute left-1/2 top-0 z-10 inline-flex -translate-x-1/2 items-center gap-2 rounded-full py-1.5 pl-3 pr-2.5'}>
        <Eye className={'h-3.5 w-3.5 flex-shrink-0 text-neutral-500'} strokeWidth={2} aria-hidden />
        <span className={'whitespace-nowrap text-label text-neutral-600'}>
          Preview as <span className={'font-medium text-neutral-900'}>tom@bakker.dev</span>
        </span>
        <ChevronDown className={'h-3 w-3 flex-shrink-0 text-neutral-500'} strokeWidth={2} aria-hidden />
      </UICard>
      <div className={'always-light rounded-t-xl border border-b-0 border-neutral-200 bg-white px-6 pb-10 pt-10 shadow-fragment'}>
        <p className={'font-display text-h3 font-bold leading-tight tracking-[-0.01em] text-neutral-900'}>
          Your trial ends Friday
        </p>
        <p className={'mt-4 text-body text-neutral-700'}>
          Hi Tom, your Pro trial for Bakker Studio ends this week. Pick a plan to keep your projects.
        </p>
        <span className={'mt-6 inline-block rounded-lg bg-neutral-900 px-4 py-2.5 text-ui font-semibold text-white'}>
          Choose a plan
        </span>
      </div>
    </div>
  );
}

const versions = [
  {name: 'Ana Ruiz', plan: 'Pro', line: 'Your Pro plan renews on 1 January. Nothing to do.'},
  {name: 'Tom Bakker', plan: 'Free', line: 'Upgrade to Pro to bring your team into Acme.'},
];

/**
 * One email as two contacts get it: the same heading, a different paragraph
 * per plan. Light in both themes, like an email.
 */
export function EditorVersionsPicture() {
  return (
    <div className={'grid gap-4 sm:grid-cols-2'}>
      {versions.map(version => (
        <div key={version.name} className={'min-w-0'}>
          <div className={'mb-3 flex items-center gap-2.5'}>
            <Avatar name={version.name} />
            <span className={'truncate text-ui font-semibold text-neutral-900'}>{version.name}</span>
            <StatusPill>{version.plan}</StatusPill>
          </div>
          <div className={'always-light rounded-xl border border-neutral-200 bg-white px-6 py-5 shadow-fragment'}>
            <p className={'text-lead font-bold text-neutral-900'}>December at Acme</p>
            <p className={'mt-2 text-ui text-neutral-700'}>{version.line}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
