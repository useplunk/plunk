import type {Campaign, Template} from '@plunk/db';

/** What a template and a campaign have in common, as their forms hold it. */
export interface EmailForm {
  name: string;
  description: string;
  subject: string;
  body: string;
  from: string;
  fromName: string;
  replyTo: string;
  type: Template['type'];
  /** Open and click tracking: null follows the project's tracking mode. */
  tracking: boolean | null;
}

export const EMPTY_EMAIL: EmailForm = {
  name: '',
  description: '',
  subject: '',
  body: '',
  from: '',
  fromName: '',
  replyTo: '',
  type: 'MARKETING',
  tracking: null,
};

export function emailFormOf({
  name,
  description,
  subject,
  body,
  from,
  fromName,
  replyTo,
  type,
  tracking,
}: Template | Campaign): EmailForm {
  return {
    name,
    description: description ?? '',
    subject,
    body,
    from,
    fromName: fromName ?? '',
    replyTo: replyTo ?? '',
    type,
    tracking,
  };
}

/** The form as the API takes it. */
export function emailPayload({name, description, subject, body, from, fromName, replyTo, type, tracking}: EmailForm) {
  return {
    name,
    description,
    subject,
    body,
    from,
    fromName: fromName || null,
    replyTo: replyTo || null,
    type,
    tracking,
  };
}

/** What still has to be filled in before the email can be created, if anything. */
export function missingEmailField({name, subject, body, from}: EmailForm): string | null {
  if (!name.trim()) return 'Name is required';
  if (!subject.trim()) return 'Email subject is required';
  if (!body.trim()) return 'Email body is required';
  if (!from.trim()) return 'From address is required';
  return null;
}
