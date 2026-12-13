import type {Activity} from '@plunk/types';
import {Badge, Button, cn, ConfirmDialog} from '@plunk/ui';
import dayjs from 'dayjs';
import {CalendarX, ChevronRight, Eye} from 'lucide-react';
import Link from 'next/link';
import {memo, type ReactNode, useState} from 'react';
import {toast} from 'sonner';
import useSWR from 'swr';

import {errorText, network} from '../../lib/network';

import {EmailPreviewModal, type EmailPreviewModalProps} from '../EmailPreviewModal';

import {
  getActivityDisplay,
  getEventData,
  getSource,
  getSubscriptionReason,
  isEmailActivity,
  SCHEDULED_EMAIL,
  str,
} from './activityDisplay';

/** "5 minutes ago" for today; older rows sit under a day heading, so the clock time reads better there */
function formatWhen(date: dayjs.Dayjs, upcoming: boolean): string {
  if (upcoming) {
    return date.isSame(dayjs(), 'day') ? `today at ${date.format('HH:mm')}` : date.format('ddd, MMM D [at] HH:mm');
  }
  if (!date.isSame(dayjs(), 'day')) {
    return date.format('HH:mm');
  }
  const minutes = dayjs().diff(date, 'minute');
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`;
  const hours = dayjs().diff(date, 'hour');
  return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
}

/**
 * The details revealed when a row is opened: everything the row had no room for, and in
 * particular the "why" behind it (the link clicked, the bounce type, the event payload).
 */
function getDetails(activity: Activity): {label: string; value: ReactNode}[] {
  const {type, metadata} = activity;
  const rows: {label: string; value: ReactNode}[] = [];
  const add = (label: string, value: ReactNode | undefined) => {
    if (value !== undefined && value !== null && value !== '') rows.push({label, value});
  };

  if (isEmailActivity(type) || type === SCHEDULED_EMAIL) {
    add('Subject', str(metadata.subject));
    const fromName = str(metadata.fromName);
    const from = str(metadata.from);
    const isInbound = metadata.sourceType === 'INBOUND';
    add('From', isInbound ? activity.contactEmail : from && (fromName ? `${fromName} <${from}>` : from));
    add('To', isInbound ? from : activity.contactEmail);
    add('Reply-to', str(metadata.replyTo));
  }

  if (type === 'email.clicked') {
    const link = str(metadata.link);
    add(
      'Link',
      link && (
        <a
          href={link}
          target="_blank"
          rel="noreferrer noopener"
          className="break-all underline-offset-4 hover:underline"
        >
          {link}
        </a>
      ),
    );
  }

  if (type === 'email.bounced') {
    const bounceType = str(metadata.bounceType);
    add(
      'Bounce',
      bounceType === 'Permanent'
        ? 'Hard bounce: the address does not exist or refuses mail. The contact was unsubscribed.'
        : bounceType
          ? `${bounceType} bounce. The contact was unsubscribed to be safe.`
          : undefined,
    );
    add('Error', str(metadata.error));
  }

  if (type === 'email.complaint') {
    add('Complaint', 'The recipient marked this email as spam. The contact was unsubscribed.');
  }

  if (type === 'workflow.started' || type === 'workflow.completed') {
    add('Status', str(metadata.status)?.toLowerCase());
    add('Exit reason', str(metadata.exitReason));
  }

  if (type === 'contact.subscribed' || type === 'contact.unsubscribed') {
    add('Reason', getSubscriptionReason(metadata));
    add('From email', str(metadata.sourceSubject));
  }

  if (type === 'campaign.scheduled' || type === 'workflow.email.scheduled') {
    add('Sends', dayjs(activity.timestamp).format('ddd, MMM D, YYYY [at] HH:mm'));
    add('Subject', str(metadata.subject));
  }

  if (type === SCHEDULED_EMAIL) {
    add('Sends', dayjs(activity.timestamp).format('ddd, MMM D, YYYY [at] HH:mm'));
  }

  return rows;
}

interface ActivityItemProps {
  activity: Activity;
  status?: 'upcoming' | 'completed';
  /** Called after the row changed what is scheduled, so the feed can reload */
  onChange?: () => void;
}

export const ActivityItem = memo(function ActivityItem({activity, status = 'completed', onChange}: ActivityItemProps) {
  const [open, setOpen] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const config = getActivityDisplay(activity);
  const Icon = config.icon;
  const timestamp = dayjs(activity.timestamp);
  const isUpcoming = status === 'upcoming';
  const source = getSource(activity);
  const titleHref =
    (activity.type === 'workflow.started' || activity.type === 'workflow.completed') &&
    str(activity.metadata.workflowId)
      ? `/workflows/${str(activity.metadata.workflowId)}`
      : undefined;
  const details = getDetails(activity);
  const eventData = getEventData(activity.metadata);
  const canPreview =
    (isEmailActivity(activity.type) || activity.type === SCHEDULED_EMAIL) &&
    !!str(activity.metadata.subject) &&
    !!str(activity.metadata.emailId);
  const canCancel = activity.type === SCHEDULED_EMAIL && isUpcoming && !!str(activity.metadata.emailId);

  const cancelScheduled = async () => {
    try {
      await network.fetch('POST', `/emails/${String(activity.metadata.emailId)}/cancel`);
      toast.success('Scheduled email canceled');
      onChange?.();
    } catch (error) {
      toast.error(errorText(error, 'Could not cancel this email'));
      // It may have gone out meanwhile; reloading shows where it is now
      onChange?.();
      throw error;
    }
  };
  const detailsId = `activity-${activity.id}`;

  return (
    <li className={cn(open && 'bg-neutral-50/60')}>
      <div
        // The whole row toggles, but links and buttons inside it keep their own behaviour
        onClick={e => {
          if ((e.target as HTMLElement).closest('a, button')) return;
          setOpen(o => !o);
        }}
        className={cn(
          'grid cursor-pointer grid-cols-[2.5rem_minmax(0,1fr)_auto] items-start gap-x-4 px-4 py-4 transition-colors hover:bg-neutral-50 sm:px-6',
          isUpcoming && 'opacity-80',
        )}
      >
        <span
          aria-hidden
          className={cn(
            'flex h-10 w-10 items-center justify-center rounded-lg',
            config.tile,
            isUpcoming && 'border-2 border-dashed border-neutral-300',
          )}
        >
          <Icon className="h-5 w-5" />
        </span>

        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2">
            {titleHref ? (
              <Link
                href={titleHref}
                className="truncate text-sm font-medium text-neutral-900 underline-offset-4 hover:underline"
              >
                {config.title}
              </Link>
            ) : (
              <span className="truncate text-sm font-medium text-neutral-900">{config.title}</span>
            )}
            <Badge variant={config.badge.variant} className="shrink-0">
              {config.badge.label}
            </Badge>
          </div>
          <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-neutral-500">
            {activity.contactEmail &&
              (activity.contactId ? (
                <Link
                  href={`/contacts/${activity.contactId}`}
                  className="truncate text-neutral-600 underline-offset-4 hover:text-neutral-900 hover:underline"
                >
                  {activity.contactEmail}
                </Link>
              ) : (
                <span className="truncate text-neutral-600">{activity.contactEmail}</span>
              ))}
            {source &&
              (source.href ? (
                <Link href={source.href} className="truncate underline-offset-4 hover:text-neutral-900 hover:underline">
                  {source.label}
                </Link>
              ) : (
                <span className="truncate">{source.label}</span>
              ))}
            {config.detail && <span className="truncate">{config.detail}</span>}
            <span className={cn('sm:hidden', isUpcoming ? 'font-medium text-neutral-700' : 'text-neutral-400')}>
              {formatWhen(timestamp, isUpcoming)}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 pt-0.5">
          <time
            dateTime={timestamp.toISOString()}
            title={timestamp.format('ddd, MMM D, YYYY [at] HH:mm:ss')}
            className={cn(
              // On phones the time moves under the title, where it does not squeeze it
              'hidden whitespace-nowrap text-xs sm:block',
              isUpcoming ? 'font-medium text-neutral-700' : 'text-neutral-400',
            )}
          >
            {formatWhen(timestamp, isUpcoming)}
          </time>
          <button
            type="button"
            onClick={() => setOpen(o => !o)}
            aria-expanded={open}
            aria-controls={detailsId}
            aria-label={open ? 'Hide details' : 'Show details'}
            className="flex h-6 w-6 items-center justify-center rounded text-neutral-400 hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900"
          >
            <ChevronRight
              className={cn(
                'h-3.5 w-3.5 transition-transform duration-150 motion-reduce:transition-none',
                open && 'rotate-90',
              )}
            />
          </button>
        </div>
      </div>

      {open && (
        <div id={detailsId} className="pb-5 pl-[calc(1rem+2.5rem+1rem)] pr-4 sm:pl-[calc(1.5rem+2.5rem+1rem)] sm:pr-6">
          {details.length > 0 && (
            <dl className="grid grid-cols-[6rem_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-xs">
              {details.map(row => (
                <div key={row.label} className="contents">
                  <dt className="text-neutral-500">{row.label}</dt>
                  <dd className="min-w-0 text-neutral-900">{row.value}</dd>
                </div>
              ))}
            </dl>
          )}

          {eventData && Object.keys(eventData).length > 0 && (
            <pre className="mt-3 max-h-64 overflow-auto rounded-md border border-neutral-200 bg-white p-3 text-xs leading-5 text-neutral-700">
              <code>{JSON.stringify(eventData, null, 2)}</code>
            </pre>
          )}

          {(canPreview || canCancel) && (
            <div className="mt-3 flex flex-wrap gap-2">
              {canPreview && (
                <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setShowPreview(true)}>
                  <Eye className="h-3 w-3" />
                  Preview email
                </Button>
              )}
              {canCancel && (
                <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setConfirmCancel(true)}>
                  <CalendarX className="h-3 w-3" />
                  Cancel send
                </Button>
              )}
            </div>
          )}

          {details.length === 0 && !eventData && !canPreview && (
            <p className="text-xs text-neutral-500">Nothing more was recorded for this activity.</p>
          )}
        </div>
      )}

      {canCancel && (
        <ConfirmDialog
          open={confirmCancel}
          onOpenChange={setConfirmCancel}
          onConfirm={cancelScheduled}
          title="Cancel this scheduled email?"
          description={`It will not be sent to ${activity.contactEmail ?? 'this contact'} and is not billed. To send it later, send it again from your code.`}
          cancelText="Keep it scheduled"
          confirmText="Cancel send"
          icon={CalendarX}
          variant="destructive"
        />
      )}

      {showPreview && canPreview && (
        <FeedEmailPreview
          emailId={String(activity.metadata.emailId)}
          open={showPreview}
          onOpenChange={setShowPreview}
          subject={String(activity.metadata.subject)}
          replyTo={str(activity.metadata.replyTo)}
          {...(activity.metadata.sourceType === 'INBOUND'
            ? {from: activity.contactEmail, toEmail: str(activity.metadata.from)}
            : {
                from: str(activity.metadata.from),
                fromName: str(activity.metadata.fromName),
                toName: str(activity.metadata.toName),
                toEmail: activity.contactEmail,
              })}
        />
      )}
    </li>
  );
});

/**
 * The feed leaves email bodies out, since they are full HTML documents repeated once per
 * lifecycle step on every poll. The preview fetches the one it shows when it opens.
 */
function FeedEmailPreview({emailId, ...props}: {emailId: string} & Omit<EmailPreviewModalProps, 'body' | 'failed'>) {
  const {data, error} = useSWR<{body: string}>(`/activity/emails/${emailId}`, {revalidateOnFocus: false});

  return <EmailPreviewModal {...props} body={data?.body} failed={!!error} />;
}
