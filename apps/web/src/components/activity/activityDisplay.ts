import type {Activity} from '@plunk/types';
import {
  AlertCircle,
  CalendarClock,
  CheckCheck,
  CheckCircle,
  Clock,
  Eye,
  Inbox,
  type LucideIcon,
  MailCheck,
  MailX,
  MousePointerClick,
  Send,
  ShieldAlert,
  Workflow,
  XCircle,
  Zap,
} from 'lucide-react';

import {formatCount, formatDate} from '../../lib/format';

type Metadata = Record<string, unknown>;

export const str = (value: unknown): string | undefined => (typeof value === 'string' && value ? value : undefined);
const num = (value: unknown): number | undefined => (typeof value === 'number' ? value : undefined);

export function isEmailActivity(type: string): boolean {
  return type.startsWith('email.');
}

/** A transactional email sent with `delivery.at`, waiting for its time */
export const SCHEDULED_EMAIL = 'transactional.scheduled';

/**
 * Read an event's payload, which Prisma types as JsonValue
 */
export function getEventData(metadata: Metadata): Record<string, unknown> | undefined {
  const {eventData} = metadata;
  return eventData && typeof eventData === 'object' && !Array.isArray(eventData)
    ? (eventData as Record<string, unknown>)
    : undefined;
}

/**
 * Human-readable cause of a subscription change, when the event recorded one.
 * Only the bounce and complaint paths write a reason today, so anything else
 * stays undefined rather than guessing at a source.
 */
export function getSubscriptionReason(metadata: Metadata): string | undefined {
  const eventData = getEventData(metadata);

  switch (eventData?.reason) {
    case 'bounce':
      return 'Removed after a hard bounce';
    case 'complaint':
      return 'Removed after a spam complaint';
    case 'snooze': {
      // Snoozing reuses `contact.unsubscribed`, so without this the feed would report a
      // recipient who asked for a two-week break as a lost subscriber.
      const until = formatSnoozeDate(eventData?.snoozedUntil);
      return until ? `Snoozed until ${until}` : 'Snoozed';
    }
    case 'snooze_expired':
      return 'Snooze ended, resubscribed automatically';
    default:
      return undefined;
  }
}

/**
 * The `reason` on a subscription event, when it is one of the snooze ones.
 *
 * Snoozing is not a distinct event type -- it rides on `contact.subscribed` /
 * `contact.unsubscribed` so that workflows and counters pick it up for free -- so the row's
 * icon and badge have to be chosen from this rather than from the event name.
 */
function getSnoozeReason(metadata: Metadata): 'snooze' | 'snooze_expired' | undefined {
  const reason = getEventData(metadata)?.reason;
  return reason === 'snooze' || reason === 'snooze_expired' ? reason : undefined;
}

function formatSnoozeDate(value: unknown): string | undefined {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? formatDate(value) : undefined;
}

/**
 * Where an activity came from, as a link when the source still has a page. Email rows
 * carry the campaign, workflow or template id; subscription rows only the source names.
 */
export function getSource(activity: Activity): {label: string; href?: string} | undefined {
  const {type, metadata} = activity;
  // Workflow rows are titled by their workflow, which links there itself
  if (type.startsWith('workflow.') && type !== 'workflow.email.scheduled') return undefined;
  const campaign = str(metadata.campaignName);
  if (campaign) {
    return {label: `Campaign: ${campaign}`, href: str(metadata.campaignId) && `/campaigns/${str(metadata.campaignId)}`};
  }
  const workflow = str(metadata.workflowName);
  if (workflow) {
    return {label: `Workflow: ${workflow}`, href: str(metadata.workflowId) && `/workflows/${str(metadata.workflowId)}`};
  }
  if (str(metadata.templateId)) {
    return {label: 'Transactional template', href: `/templates/${str(metadata.templateId)}`};
  }
  if (metadata.sourceType === 'TRANSACTIONAL') {
    return {label: 'Transactional'};
  }
  return undefined;
}

const TILE = {
  neutral: 'bg-neutral-100 text-neutral-700',
  amber: 'bg-amber-50 text-amber-700',
  emerald: 'bg-emerald-50 text-emerald-700',
  sky: 'bg-sky-50 text-sky-700',
  red: 'bg-red-50 text-red-700',
};

interface ActivityDisplay {
  icon: LucideIcon;
  /** Tile colours: each kind of activity keeps its own, so the feed reads at a glance */
  tile: string;
  title: string;
  badge: {label: string; variant: 'default' | 'neutral' | 'destructive' | 'outline'};
  /** One line under the title, after the contact; the source link is added separately */
  detail?: string;
}

/** How every list of activity names and colours one entry. */
export function getActivityDisplay(activity: Activity): ActivityDisplay {
  const {type, metadata} = activity;
  const subject = str(metadata.subject);

  switch (type) {
    case 'event.triggered':
      return {
        icon: Zap,
        tile: TILE.amber,
        title: str(metadata.eventName) ?? 'Event triggered',
        badge: {label: 'Event', variant: 'default'},
      };

    case 'email.sent':
      return {
        icon: Send,
        tile: TILE.neutral,
        title: subject ?? 'Email sent',
        badge: {label: 'Sent', variant: 'default'},
      };

    case 'email.delivered':
      return {
        icon: CheckCircle,
        tile: TILE.emerald,
        title: subject ?? 'Email delivered',
        badge: {label: 'Delivered', variant: 'default'},
      };

    case 'email.received':
      return {
        icon: Inbox,
        tile: TILE.neutral,
        title: subject ?? 'Email received',
        badge: {label: 'Received', variant: 'default'},
        detail: activity.contactEmail ? `From ${activity.contactEmail}` : 'Inbound email',
      };

    case 'email.opened': {
      const opens = num(metadata.totalOpens);
      return {
        icon: Eye,
        tile: TILE.emerald,
        title: subject ?? 'Email opened',
        badge: {label: 'Opened', variant: 'default'},
        detail: opens && opens > 1 ? `Opened ${opens} times` : undefined,
      };
    }

    case 'email.clicked': {
      const clicks = num(metadata.totalClicks);
      return {
        icon: MousePointerClick,
        tile: TILE.sky,
        title: subject ?? 'Email clicked',
        badge: {label: 'Clicked', variant: 'default'},
        detail: clicks && clicks > 1 ? `Clicked ${clicks} times` : undefined,
      };
    }

    case 'email.bounced':
      return {
        icon: XCircle,
        tile: TILE.red,
        title: subject ?? 'Email bounced',
        badge: {label: 'Bounced', variant: 'destructive'},
        detail: str(metadata.bounceType) === 'Permanent' ? 'Hard bounce' : undefined,
      };

    case 'email.complaint':
      return {
        icon: ShieldAlert,
        tile: TILE.red,
        title: subject ?? 'Spam complaint',
        badge: {label: 'Complaint', variant: 'destructive'},
      };

    case 'workflow.started':
      return {
        icon: Workflow,
        tile: TILE.amber,
        title: str(metadata.workflowName) ?? 'Workflow started',
        badge: {label: 'Started', variant: 'default'},
      };

    case 'workflow.completed':
      return {
        icon: CheckCheck,
        tile: TILE.amber,
        title: str(metadata.workflowName) ?? 'Workflow completed',
        badge: {label: 'Completed', variant: 'default'},
        detail: str(metadata.exitReason) ? `Exited: ${str(metadata.exitReason)}` : undefined,
      };

    case 'contact.subscribed': {
      const resumed = getSnoozeReason(metadata) === 'snooze_expired';
      return {
        icon: resumed ? Clock : MailCheck,
        tile: TILE.emerald,
        title: str(metadata.sourceSubject) ?? (resumed ? 'Snooze ended' : 'Contact subscribed'),
        badge: {label: resumed ? 'Resumed' : 'Subscribed', variant: 'default'},
        detail: getSubscriptionReason(metadata),
      };
    }

    case 'contact.unsubscribed': {
      const snoozed = getSnoozeReason(metadata) === 'snooze';
      return {
        icon: snoozed ? Clock : MailX,
        tile: TILE.neutral,
        title: str(metadata.sourceSubject) ?? (snoozed ? 'Contact snoozed' : 'Contact unsubscribed'),
        // `outline` is this feed's marker for scheduled, not-yet-happened items; a past
        // opt-out takes the muted fill instead.
        badge: {label: snoozed ? 'Snoozed' : 'Unsubscribed', variant: 'neutral'},
        detail: getSubscriptionReason(metadata),
      };
    }

    case 'campaign.scheduled': {
      const recipients = num(metadata.totalRecipients);
      return {
        icon: CalendarClock,
        tile: TILE.sky,
        title: str(metadata.campaignName) ?? 'Campaign scheduled',
        badge: {label: 'Scheduled', variant: 'outline'},
        detail: recipients ? `${formatCount(recipients)} recipients` : undefined,
      };
    }

    case 'workflow.email.scheduled':
      return {
        icon: CalendarClock,
        tile: TILE.amber,
        title: str(metadata.stepName) ?? 'Workflow email scheduled',
        badge: {label: 'Scheduled', variant: 'outline'},
        detail: subject,
      };

    case SCHEDULED_EMAIL:
      return {
        icon: CalendarClock,
        tile: TILE.neutral,
        title: subject ?? 'Email scheduled',
        badge: {label: 'Scheduled', variant: 'outline'},
      };

    default:
      return {
        icon: AlertCircle,
        tile: TILE.neutral,
        title: 'Unknown activity',
        badge: {label: 'Unknown', variant: 'outline'},
      };
  }
}
