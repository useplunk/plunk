import {motion} from 'framer-motion';
import {ArrowRight, Clock, Layers, Mail, Split, Zap} from 'lucide-react';
import Link from 'next/link';
import React from 'react';

import {DeliveryIssuesFragment} from '../snippets/FeatureFragments';
import {Avatar, SnippetRow, StatusPill, TimeAgo, UICard} from '../snippets/fragments';

/**
 * The ink tile's colours. In the dark it does not flip to near-white like
 * other ink blocks: it becomes one step lighter than the page, with light
 * text, which keeps dark mode's contrast soft.
 */
const INK = {
  surface: 'bg-neutral-900 dark:bg-neutral-200',
  hover: 'hover:bg-neutral-800 dark:hover:bg-neutral-300',
  strong: 'text-white dark:text-neutral-900',
  muted: 'text-white/65 dark:text-neutral-600',
  rule: 'border-white/15 dark:border-neutral-300',
};

/**
 * The homepage's "everything else" section as one picture: contact history
 * leads (it is the one tile that shows all kinds of email on one person), the
 * rest support it at smaller sizes. Neighbours differ in kind across and down:
 * a record, an ink readout, a list, a flow, a message, a line of type, a
 * report. No name or string appears in two tiles.
 *
 * Every tile puts its copy at the top as one run-in line and pins its picture
 * to the bottom, where the tile crops it.
 */

type Tile = {
  title: string;
  copy: string;
  /** Only for tiles with a page of their own. */
  href?: string;
  /** Grid spans per breakpoint. */
  span: string;
  /** The one ink tile; it flips to light grey in dark mode like every ink block. */
  ink?: boolean;
  picture: React.ReactNode;
  /**
   * The history card runs past the bottom edge (further than the padding, so
   * its rounded corners fall outside) and the tile crops it, so it reads as a
   * longer record. Every other picture is whole inside the padding.
   */
  bleed?: string;
  /** Where the picture sits in the space under the copy; the bottom by default. */
  place?: string;
};

const BLEED_BOTTOM = '-mb-12 sm:-mb-14';

/* ---------- Pictures ---------- */

const history = [
  {source: 'Transactional', event: 'Receipt #3980 delivered', when: '2d'},
  {source: 'Campaign', event: 'Opened “August update”', when: '5d'},
  {source: 'Inbound', event: 'Replied “Thanks, all sorted”', when: '1w'},
  {source: 'Workflow', event: 'Finished “Onboarding”', when: '3w'},
  {source: 'Transactional', event: 'Password reset delivered', when: '1mo'},
];

/** Runs off the right and bottom edges, so it reads as a longer record. */
function HistoryPicture() {
  return (
    <UICard>
      <div className={'p-5 sm:px-6'}>
        <SnippetRow
          leading={<Avatar name={'Ana Ruiz'} />}
          title={'Ana Ruiz'}
          label={'ana@acme.com'}
          labelPosition={'below'}
          trailing={<StatusPill tone={'ok'}>Subscribed</StatusPill>}
        />
      </div>
      <ul className={'divide-y divide-neutral-100 border-t border-neutral-100'}>
        {history.map(item => (
          <li key={item.event} className={'flex items-center gap-4 px-5 py-3.5 sm:px-6'}>
            <span className={'hidden w-28 flex-shrink-0 sm:block'}>
              <StatusPill>{item.source}</StatusPill>
            </span>
            <span className={'min-w-0 flex-1 truncate text-ui text-neutral-800'}>{item.event}</span>
            <TimeAgo>{item.when}</TimeAgo>
          </li>
        ))}
      </ul>
    </UICard>
  );
}

/**
 * A sent campaign as one figure, set in type on the ink tile rather than as
 * another card. The label names the campaign, so the number reads as that
 * send's result, not as a claim about Plunk.
 */
function CampaignPicture() {
  return (
    <div>
      <p className={`font-display text-display font-extrabold leading-none tracking-[-0.04em] tabular-nums ${INK.strong}`}>
        46%
      </p>
      <p className={`mt-3 text-lead ${INK.muted}`}>opened the August product update</p>
      <div className={`mt-6 flex items-center gap-3 border-t pt-5 ${INK.rule}`}>
        <StatusPill tone={'ok'}>Sent</StatusPill>
        <span className={`text-ui tabular-nums ${INK.muted}`}>12,480 recipients</span>
      </div>
    </div>
  );
}

const segmentMoves = [
  {name: 'Tom Bakker', move: 'Joined', when: '2m ago'},
  {name: 'Priya Nair', move: 'Active again, left', when: '1h ago'},
];

/** The rule, its live count, and people moving in and out on their own. */
function SegmentPicture() {
  return (
    <UICard>
      <div className={'p-4'}>
        <SnippetRow
          icon={Layers}
          label={'Inactive for 30+ days'}
          title={'Pro, gone quiet'}
          trailing={<span className={'text-ui font-semibold text-neutral-900 tabular-nums'}>2,455</span>}
        />
      </div>
      <ul className={'divide-y divide-neutral-100 border-t border-neutral-100'}>
        {segmentMoves.map(row => (
          <li key={row.name} className={'px-4 py-3'}>
            <SnippetRow
              leading={<Avatar name={row.name} />}
              title={row.name}
              label={row.move}
              labelPosition={'below'}
              trailing={<TimeAgo>{row.when}</TimeAgo>}
            />
          </li>
        ))}
      </ul>
    </UICard>
  );
}

/** The thin line between steps, the only connector the builder draws. */
function Connector() {
  return (
    <span
      aria-hidden
      className={'mx-auto h-5 w-px flex-shrink-0 bg-neutral-300 lg:mx-0 lg:h-px lg:w-auto lg:min-w-5 lg:flex-1'}
    />
  );
}

/** One sequence, left to right on wide tiles and top to bottom when the tile narrows. */
function WorkflowPicture() {
  return (
    <div className={'flex flex-col lg:flex-row lg:items-center'}>
      <UICard className={'px-3 py-2.5 lg:flex-shrink-0'}>
        <SnippetRow icon={Zap} label={'Trigger'} title={'Contact signs up'} />
      </UICard>
      <Connector />
      <UICard className={'px-3 py-2.5 lg:flex-shrink-0'}>
        <SnippetRow icon={Mail} label={'Send email'} title={'Welcome to Acme'} />
      </UICard>
      <Connector />
      <UICard className={'inline-flex items-center gap-2.5 self-center py-2.5 pl-3 pr-4 lg:flex-shrink-0'}>
        <Clock className={'h-4 w-4 text-neutral-500'} strokeWidth={1.75} aria-hidden />
        <span className={'whitespace-nowrap text-ui font-semibold text-neutral-900'}>Wait 3 days</span>
      </UICard>
      <Connector />
      <UICard className={'p-3 lg:flex-shrink-0'}>
        <SnippetRow icon={Split} label={'Condition'} title={'Came back?'} />
        <div className={'mt-3 flex flex-col gap-1.5 border-t border-neutral-100 pt-3'}>
          {[
            {answer: 'Yes', next: 'Send tips'},
            {answer: 'No', next: 'Send a nudge'},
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
  );
}

/** A message arriving at the project's own domain, and the contact it creates. */
function InboundPicture() {
  return (
    <UICard className={'p-4'}>
      <SnippetRow
        leading={<Avatar name={'Max Weber'} />}
        label={'To support@acme.com'}
        title={'Max Weber'}
        trailing={<TimeAgo>now</TimeAgo>}
      />
      <p className={'mt-3 text-ui text-neutral-700'}>Is there an annual plan? We’d like to pay for the year.</p>
      <div className={'mt-4 border-t border-neutral-100 pt-3'}>
        <StatusPill tone={'ok'}>Added as a contact</StatusPill>
      </div>
    </UICard>
  );
}

/** Type, not a card: the address as it was entered, and the correction. */
function ValidationPicture() {
  return (
    <div>
      <p className={'font-mono text-2xl text-neutral-900 sm:text-h3'}>
        jordan@
        <span className={'underline decoration-warn decoration-wavy decoration-2 underline-offset-[6px]'}>gmial</span>
        .com
      </p>
      <p className={'mt-4 text-lead text-neutral-600'}>
        Did you mean <span className={'font-semibold text-neutral-900'}>gmail.com</span>?
      </p>
    </div>
  );
}

/* ---------- Grid ---------- */

const tiles: Tile[] = [
  {
    title: 'One history per contact.',
    copy: 'Receipts, campaigns and replies on one timeline.',
    span: 'md:col-span-6 lg:col-span-8 lg:min-h-[30rem]',
    picture: <HistoryPicture />,
    bleed: BLEED_BOTTOM,
  },
  {
    title: 'Campaigns.',
    copy: 'Send to everyone or one segment, and see who opened.',
    href: '/features/campaigns',
    span: 'md:col-span-3 lg:col-span-4 lg:min-h-[30rem]',
    ink: true,
    picture: <CampaignPicture />,
  },
  {
    title: 'Audiences that stay current.',
    copy: 'Tomorrow’s campaign reaches whoever matches tomorrow.',
    href: '/features/segments',
    span: 'md:col-span-3 lg:col-span-4',
    picture: <SegmentPicture />,
  },
  {
    title: 'Sequences that start in your product.',
    copy: 'Someone signs up. Plunk sends the welcome, waits three days and checks whether they came back.',
    href: '/features/workflows',
    span: 'md:col-span-6 lg:col-span-8',
    picture: <WorkflowPicture />,
    place: 'justify-center',
  },
  {
    title: 'Inbound email.',
    copy: 'Mail to support@ becomes a contact and can start a workflow.',
    href: '/features/inbound-email',
    span: 'md:col-span-3 lg:col-span-4 lg:min-h-[24rem]',
    picture: <InboundPicture />,
  },
  {
    title: 'Email validation.',
    copy: 'Catch typos before they bounce.',
    href: '/tools/verify-email',
    span: 'md:col-span-3 lg:col-span-4 lg:min-h-[24rem]',
    picture: <ValidationPicture />,
  },
  {
    title: 'Reputation monitoring.',
    copy: 'See why emails didn’t arrive, and what to fix.',
    href: '/guides/email-sender-reputation',
    span: 'md:col-span-6 lg:col-span-4 lg:min-h-[24rem]',
    picture: <DeliveryIssuesFragment />,
  },
];

export function HomeBento() {
  return (
    <div className={'grid gap-4 md:grid-cols-6 lg:grid-cols-12'}>
      {tiles.map((tile, i) => {
        const surface = tile.ink ? INK.surface : 'bg-tile';
        const hover = tile.href ? (tile.ink ? INK.hover : 'hover:bg-neutral-200/60') : '';
        const className = `group relative flex flex-col overflow-hidden rounded-card p-8 transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-neutral-900 sm:p-10 ${surface} ${hover}`;
        const body = (
          <>
            <p className={`max-w-[36ch] text-lead ${tile.ink ? INK.muted : 'text-neutral-600'}`}>
              <span className={`font-semibold ${tile.ink ? INK.strong : 'text-neutral-900'}`}>{tile.title}</span>{' '}
              {tile.copy}
            </p>
            {/* Mock data with made-up names stays out of search snippets. */}
            <div className={`mt-10 flex flex-1 flex-col ${tile.place ?? 'justify-end'} ${tile.bleed ?? ''}`} data-nosnippet>
              {tile.picture}
            </div>
          </>
        );

        return (
          <motion.div
            key={tile.title}
            initial={{opacity: 0, y: 10}}
            whileInView={{opacity: 1, y: 0}}
            viewport={{once: true, margin: '-8%'}}
            transition={{duration: 0.5, delay: (i % 3) * 0.1, ease: [0.23, 1, 0.32, 1]}}
            className={`grid ${tile.span}`}
          >
            {tile.href ? (
              <Link href={tile.href} className={className}>
                {body}
              </Link>
            ) : (
              <div className={className}>{body}</div>
            )}
          </motion.div>
        );
      })}
    </div>
  );
}
