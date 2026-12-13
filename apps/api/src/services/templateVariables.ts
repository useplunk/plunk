import {templateVariables as sharedTemplateVariables} from '@plunk/shared';

import {DASHBOARD_URI} from '../app/constants.js';

import {withSourceEmail} from './EmailHeaderService.js';

/** The variables of an email or webhook, with its list management links attributed to the email when given. */
export function templateVariables(
  contact: {id: string; email: string; data: unknown},
  {sourceEmailId, ...options}: {event?: unknown; transient?: Record<string, unknown>; sourceEmailId?: string} = {},
): Record<string, unknown> {
  const page = (path: string) => withSourceEmail(`${DASHBOARD_URI}/${path}/${contact.id}`, sourceEmailId);

  return sharedTemplateVariables(
    contact,
    {unsubscribeUrl: page('unsubscribe'), subscribeUrl: page('subscribe'), manageUrl: page('manage')},
    options,
  );
}
