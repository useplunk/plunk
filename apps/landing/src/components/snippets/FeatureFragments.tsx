import {Check} from 'lucide-react';
import React from 'react';

import {UICard} from './fragments';

/**
 * The claim fragments for the feature pages, one small piece of product per
 * claim. Each page's hero already shows the feature's main moments, so these
 * show what happens around them rather than repeating them.
 */

/* ---------- Segments ---------- */

/** The audience picker on a campaign, with a segment chosen. */
export function SegmentCampaignFragment() {
  const options = [
    {name: 'Pro customers', count: '2,455 contacts', selected: true},
    {name: 'Everyone', count: '12,480 contacts', selected: false},
  ];

  return (
    <UICard className={'w-full max-w-xs p-2'}>
      <p className={'px-3 pb-1 pt-2 text-label text-neutral-500'}>Send “August update” to</p>
      {options.map(option => (
        <div
          key={option.name}
          className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 ${option.selected ? 'bg-neutral-100' : ''}`}
        >
          <span className={'min-w-0'}>
            <span className={'block text-ui font-semibold text-neutral-900'}>{option.name}</span>
            <span className={'block text-label text-neutral-500'}>{option.count}</span>
          </span>
          {option.selected && <Check aria-hidden strokeWidth={2.25} className={'h-4 w-4 text-neutral-900'} />}
        </div>
      ))}
    </UICard>
  );
}

/* ---------- Inbound email ---------- */

/* ---------- MCP ---------- */

/* ---------- Homepage: also in every plan ---------- */

/**
 * Settings → Security's causes list: failures grouped by cause, the largest opened in place with
 * what to fix. One fix line stands in for the dashboard's longer advice.
 */
export function DeliveryIssuesFragment() {
  const causes = [
    {label: 'Blocked as spam', value: '1.4%', fix: 'Remove the link shortener.'},
    {label: 'Mailbox full', value: '0.3%'},
    {label: 'Address doesn’t exist', value: '0.2%'},
  ];

  return (
    <UICard className={'w-full max-w-xs'}>
      <p className={'px-4 py-3 text-ui font-semibold text-neutral-900'}>Why emails didn’t arrive</p>
      <ul className={'divide-y divide-neutral-100 border-t border-neutral-100'}>
        {causes.map(cause => (
          <li key={cause.label} className={`px-4 py-3 ${cause.fix ? 'bg-neutral-50' : ''}`}>
            <div className={'flex items-baseline justify-between gap-3 text-ui'}>
              <span className={cause.fix ? 'font-medium text-neutral-900' : 'text-neutral-600'}>{cause.label}</span>
              <span className={'font-semibold text-neutral-900 tabular-nums'}>{cause.value}</span>
            </div>
            {cause.fix && <p className={'mt-1 text-label text-neutral-500'}>{cause.fix}</p>}
          </li>
        ))}
      </ul>
    </UICard>
  );
}

