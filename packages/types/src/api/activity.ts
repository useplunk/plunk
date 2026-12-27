export enum ActivityType {
  EVENT_TRIGGERED = 'event.triggered',
  EMAIL_SENT = 'email.sent',
  EMAIL_DELIVERED = 'email.delivered',
  EMAIL_RECEIVED = 'email.received',
  EMAIL_OPENED = 'email.opened',
  EMAIL_CLICKED = 'email.clicked',
  EMAIL_BOUNCED = 'email.bounced',
  EMAIL_COMPLAINT = 'email.complaint',
  CONTACT_SUBSCRIBED = 'contact.subscribed',
  CONTACT_UNSUBSCRIBED = 'contact.unsubscribed',
  CAMPAIGN_SCHEDULED = 'campaign.scheduled',
  WORKFLOW_STARTED = 'workflow.started',
  WORKFLOW_COMPLETED = 'workflow.completed',
  WORKFLOW_EMAIL_SCHEDULED = 'workflow.email.scheduled',
  // Not `email.*`: ActivityService reads that prefix as "history from email rows"
  TRANSACTIONAL_SCHEDULED = 'transactional.scheduled',
}

export interface Activity {
  id: string;
  type: ActivityType;
  timestamp: Date;
  contactEmail?: string;
  contactId?: string;
  metadata: Record<string, unknown>;
}

/** The email part of the activity statistics, all the dashboard home page needs */
export interface ActivityEmailStats {
  totalEmailsSent: number;
  totalEmailsOpened: number;
  totalEmailsClicked: number;
  /** Percentages of the emails sent, leaving out untracked ones; null when all were untracked */
  openRate: number | null;
  clickRate: number | null;
}

/**
 * Activity statistics for a project
 */
export interface ActivityStats extends ActivityEmailStats {
  totalEvents: number;
  totalWorkflowsStarted: number;
}
