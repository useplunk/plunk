import {FileText, KeyRound} from 'lucide-react';
import React from 'react';

import {SnippetRow, StatusPill, TimeAgo, UICard} from './fragments';
import {SMTP_HOST} from '../../lib/constants';

/**
 * Pictures of sending over SMTP (apps/smtp): the settings a client needs, and
 * what you get once they are in. SMTP is a developer page, so setting values
 * stay in mono; the labels do not.
 */

const env = [
  {key: 'SMTP_HOST', value: SMTP_HOST},
  {key: 'SMTP_PORT', value: '465'},
  {key: 'SMTP_USER', value: 'plunk'},
  {key: 'SMTP_PASS', value: 'sk_••••••••••••'},
];

/**
 * The hero: the four settings as they sit in an app's .env, and the email
 * that app then delivered through Plunk. Side by side from lg, stacked below.
 */
export function SmtpHeroPicture() {
  return (
    <div className={'flex flex-col items-center gap-6 px-5 py-12 sm:px-12 sm:py-20 lg:flex-row lg:justify-center lg:gap-0'}>
      <UICard className={'w-full max-w-md overflow-hidden lg:flex-shrink-0'}>
        <div className={'border-b border-neutral-200 bg-neutral-50 px-4 py-2.5 font-code text-label text-neutral-500'}>
          .env
        </div>
        <dl className={'space-y-2 overflow-hidden px-4 py-5 font-code text-label sm:px-5 sm:text-ui'}>
          {env.map(line => (
            <div key={line.key} className={'flex whitespace-nowrap'}>
              <dt className={'text-neutral-500'}>{line.key}=</dt>
              <dd className={'text-neutral-900'}>{line.value}</dd>
            </div>
          ))}
        </dl>
      </UICard>

      <span aria-hidden className={'h-6 w-px bg-neutral-300 lg:h-px lg:w-16 lg:flex-shrink-0'} />

      <div className={'w-full max-w-sm lg:flex-shrink-0'}>
        <div className={'mb-3 flex items-center justify-center gap-2'}>
          <StatusPill tone={'ok'}>Delivered</StatusPill>
          <span className={'text-label text-neutral-500'}>to tom@bakker.dev</span>
        </div>
        <div className={'always-light rounded-xl border border-neutral-200 bg-white px-6 py-6 shadow-lg'}>
          <p className={'font-display text-lead font-bold text-neutral-900'}>Reset your password</p>
          <p className={'mt-3 text-ui text-neutral-700'}>Use the button below to choose a new one.</p>
          <span className={'mt-5 inline-block rounded-lg bg-neutral-900 px-4 py-2.5 text-ui font-semibold text-white'}>
            Choose a new password
          </span>
        </div>
      </div>
    </div>
  );
}

/** An email sent over SMTP, on the contact's activity like any other. */
export function SmtpTrackingPicture() {
  return (
    <UICard className={'px-4 py-3.5'}>
      <div className={'flex items-center gap-3'}>
        <span className={'min-w-0 flex-1 truncate text-ui font-semibold text-neutral-900'}>Password reset</span>
        <StatusPill tone={'ok'}>Opened</StatusPill>
        <TimeAgo>2m</TimeAgo>
      </div>
    </UICard>
  );
}

/** A key that can only send, from one domain. */
export function SmtpKeyPicture() {
  return (
    <UICard className={'p-4'}>
      <SnippetRow icon={KeyRound} label={'Secret key'} title={'WordPress site'} />
      <div className={'mt-4 flex flex-wrap gap-2 border-t border-neutral-100 pt-4'}>
        <StatusPill>Can send email</StatusPill>
        <StatusPill>acme.com only</StatusPill>
      </div>
    </UICard>
  );
}

/** An attachment, as it went out. */
export function SmtpAttachmentPicture() {
  return (
    <UICard className={'px-3 py-2.5'}>
      <SnippetRow icon={FileText} label={'PDF · 184 KB'} title={'invoice-0412.pdf'} />
    </UICard>
  );
}

const clients = ['WordPress', 'Supabase Auth', 'Nodemailer', 'Laravel', 'Django', 'Ghost', 'n8n', 'Rails'];

/** Things that already speak SMTP, as names: no logos to vouch for. */
export function SmtpClientsPicture() {
  return (
    <ul className={'flex flex-wrap gap-2.5'}>
      {clients.map(client => (
        <li key={client}>
          <UICard className={'rounded-full px-4 py-2 text-lead font-semibold text-neutral-900'}>{client}</UICard>
        </li>
      ))}
    </ul>
  );
}
