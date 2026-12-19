import type {Contact} from '@plunk/db';
import {renderTemplate, templateVariables} from '@plunk/shared';
import {useState} from 'react';

import {publicPageUrl} from '../../lib/publicPages';
import {EmailFrame} from '../EmailFrame';
import {Segmented} from '../Segmented';

type Device = 'mobile' | 'tablet' | 'desktop';

const DEVICES: readonly {value: Device; label: string}[] = [
  {value: 'mobile', label: 'Mobile'},
  {value: 'tablet', label: 'Tablet'},
  {value: 'desktop', label: 'Desktop'},
];

/** The width the email is laid out at, which is what its media queries respond to. */
const WIDTHS: Record<Device, string> = {mobile: '375px', tablet: '768px', desktop: '1200px'};

/** The email as this contact would get it, before the footer that sending adds. */
export function EmailPreview({html, contact}: {html: string; contact: Contact}) {
  const [device, setDevice] = useState<Device>('desktop');

  const rendered = renderTemplate(
    html,
    templateVariables(contact, {
      unsubscribeUrl: publicPageUrl('unsubscribe', contact.id),
      subscribeUrl: publicPageUrl('subscribe', contact.id),
      manageUrl: publicPageUrl('manage', contact.id),
    }),
  );

  return (
    <>
      <div className="flex items-center justify-between border-t border-neutral-200 bg-neutral-100 px-4 py-2">
        <p className="text-xs font-medium text-neutral-600">
          Preview <span className="font-normal text-neutral-500">({WIDTHS[device]})</span>
        </p>
        <Segmented label="Preview width" value={device} options={DEVICES} onChange={setDevice} />
      </div>
      <div className="flex min-h-[400px] items-start justify-center overflow-auto bg-neutral-50 p-4">
        <div
          className="always-light max-w-full overflow-hidden rounded-lg border border-neutral-300 bg-white shadow-lg"
          style={{width: WIDTHS[device]}}
        >
          <EmailFrame html={rendered} />
        </div>
      </div>
    </>
  );
}
