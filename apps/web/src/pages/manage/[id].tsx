import {IconSpinner, Label, Switch} from '@plunk/ui';
import {useId} from 'react';

import {
  CardIntro,
  InlineError,
  RecipientPage,
  RichText,
  SnoozePicker,
} from '../../components/list-management/ListManagement';
import {contactStatus} from '../../lib/contactStatus';
import {formatSnoozeDate} from '../../lib/snooze';

/**
 * The preference center.
 *
 * One control per decision. The subscription switch is the whole on/off state -- including
 * ending a snooze early, which is just switching back on -- so there are no separate
 * subscribe and unsubscribe buttons doing the same thing.
 */
export default function Manage() {
  const switchId = useId();
  const statusId = useId();

  return (
    <RecipientPage page="manage">
      {({contact, translator, pending, error, subscribe, unsubscribe, snooze}) => {
        const isSwitching = pending === 'subscribe' || pending === 'unsubscribe';
        // Three states behind a two-state switch: someone who paused needs the date, not
        // "you are unsubscribed".
        const statusText = {
          subscribed: translator.t('pages.manage.subscribedStatus'),
          snoozed: translator.t('pages.snooze.status', {
            date: formatSnoozeDate(contact.snoozedUntil, contact.language),
          }),
          unsubscribed: translator.t('pages.manage.unsubscribedStatus'),
        }[contactStatus(contact)];

        return (
          <>
            <div className="flex flex-col gap-6 p-6 pb-5 sm:p-8 sm:pb-6">
              <CardIntro title={translator.t('pages.manage.title')}>
                <RichText
                  template={translator.t('pages.manage.description')}
                  values={{projectName: contact.projectName, email: contact.email}}
                />
              </CardIntro>
              <InlineError message={error} />
            </div>

            {/* Settings rows run edge to edge, divided by rules, rather than sitting in a box inside the card. */}
            <div className="divide-y divide-neutral-200 border-t border-neutral-200">
              <div className="flex items-center justify-between gap-6 px-6 py-5 sm:px-8">
                <div className="flex min-w-0 flex-col gap-1">
                  <Label htmlFor={switchId} className="text-sm font-medium text-neutral-900">
                    {translator.t('pages.manage.subscriptionLabel')}
                  </Label>
                  {/* Live, so the change a switch makes is announced, not only drawn. */}
                  <p id={statusId} aria-live="polite" className="text-sm text-neutral-600">
                    {statusText}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  {isSwitching && <IconSpinner size="sm" />}
                  <Switch
                    id={switchId}
                    checked={contact.subscribed}
                    disabled={pending !== null}
                    aria-describedby={statusId}
                    onCheckedChange={next => void (next ? subscribe() : unsubscribe())}
                  />
                </div>
              </div>

              {contact.subscribed && (
                <div className="px-6 py-4 sm:px-8">
                  <SnoozePicker translator={translator} onSnooze={snooze} disabled={pending !== null} align="start" />
                </div>
              )}
            </div>
          </>
        );
      }}
    </RecipientPage>
  );
}
