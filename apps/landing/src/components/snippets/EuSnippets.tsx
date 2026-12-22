import {Database, FileText, Mail} from 'lucide-react';
import React from 'react';

import {ChoiceList, SnippetRow, StatusPill, UICard} from './fragments';

/**
 * Where data lives and what is kept, drawn as settings rather than as a map
 * with pins: the claims on the EU page are about what the project stores and
 * how you control it. Every value here matches the DPA and privacy policy.
 */

const stored = [
  {item: 'Contacts and custom fields', count: '12,480 contacts'},
  {item: 'Templates and campaigns', count: '38 templates'},
  {item: 'Email history and events', count: '214,906 emails'},
  {item: 'Workflows', count: '6 workflows'},
];

/**
 * The EU page's hero: a project's data-location panel, wide, with the DPA on a card at its right edge from lg. The
 * counts are an example project's; the location is Hetzner, Germany (DPA).
 */
export function EuDataSnippet() {
  return (
    <div className={'relative px-5 py-10 sm:px-12 sm:py-16'}>
      <div className={'relative w-full lg:ml-[8%] lg:w-[44rem]'}>
        <UICard className={'overflow-hidden'}>
          <div className={'border-b border-neutral-200 bg-neutral-50 px-5 py-4'}>
            <SnippetRow
              icon={Database}
              label={'Data location'}
              title={'Germany, EU'}
              trailing={<StatusPill tone={'ok'}>EU only</StatusPill>}
            />
          </div>
          <ul className={'divide-y divide-neutral-100'}>
            {stored.map(row => (
              <li key={row.item} className={'flex items-center justify-between gap-4 px-5 py-4'}>
                <span className={'truncate text-ui font-semibold text-neutral-900'}>{row.item}</span>
                <span className={'flex-shrink-0 text-ui tabular-nums text-neutral-500'}>{row.count}</span>
              </li>
            ))}
          </ul>
        </UICard>

        <UICard className={'absolute left-full top-16 hidden w-72 -translate-x-4 p-5 shadow-lg lg:block'}>
          <SnippetRow icon={FileText} label={'useplunk.com/dpa'} title={'Data Processing Agreement'} />
          <div className={'mt-4 flex items-center justify-between border-t border-neutral-100 pt-4'}>
            <span className={'text-ui text-neutral-600'}>Every account</span>
            <StatusPill tone={'ok'}>Included</StatusPill>
          </div>
        </UICard>
      </div>
    </div>
  );
}

/** The project's tracking setting (TrackingMode), marketing only picked. */
export function EuTrackingPicture() {
  return (
    <ChoiceList options={[{title: 'Track all email'}, {title: 'Marketing only', selected: true}, {title: 'No tracking'}]} />
  );
}

/** An email past 90 days: its record stays, its body is gone. */
export function EuRetentionPicture() {
  return (
    <UICard>
      <div className={'px-4 py-3'}>
        <SnippetRow icon={Mail} label={'To ana@acme.com · 14 Sep'} title={'Your receipt'} trailing={<StatusPill tone={'ok'}>Delivered</StatusPill>} />
      </div>
      <div className={'flex items-center justify-between gap-4 border-t border-neutral-100 px-4 py-3'}>
        <span className={'text-ui text-neutral-600'}>Body</span>
        <StatusPill>Cleared after 90 days</StatusPill>
      </div>
    </UICard>
  );
}

/** The DPA's terms that buyers check first (sections 5 and 7 of /dpa). */
export function EuDpaPicture() {
  const terms = [
    {label: 'Breach notice', value: 'Within 48 hours'},
    {label: 'New sub-processors', value: '30 days’ notice'},
  ];
  return (
    <UICard>
      <div className={'px-4 py-3'}>
        <SnippetRow icon={FileText} label={'Part of the terms'} title={'Data Processing Agreement'} />
      </div>
      <dl className={'divide-y divide-neutral-100 border-t border-neutral-100'}>
        {terms.map(term => (
          <div key={term.label} className={'flex items-center justify-between gap-4 px-4 py-3'}>
            <dt className={'text-ui text-neutral-600'}>{term.label}</dt>
            <dd className={'text-ui font-semibold text-neutral-900'}>{term.value}</dd>
          </div>
        ))}
      </dl>
    </UICard>
  );
}
