import type {Template} from '@plunk/db';
import {Badge} from '@plunk/ui';

/** The kinds of email, for templates and campaigns alike. */
export const EMAIL_TYPES: {value: Template['type']; label: string; description: string}[] = [
  {value: 'MARKETING', label: 'Marketing', description: 'Subscribed contacts, includes unsubscribe link'},
  {value: 'TRANSACTIONAL', label: 'Transactional', description: 'All contacts, no subscription check or footer'},
  {value: 'HEADLESS', label: 'Headless', description: 'Subscribed contacts, no Plunk footer'},
];

export function EmailTypeBadge({type}: {type: Template['type']}) {
  const {label, description} = EMAIL_TYPES.find(({value}) => value === type)!;
  return (
    <Badge className="shrink-0 cursor-help" variant="neutral" title={description}>
      {label}
    </Badge>
  );
}
