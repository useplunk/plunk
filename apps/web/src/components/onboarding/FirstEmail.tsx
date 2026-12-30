import {type EmailSchemas, firstEmail} from '@plunk/shared';
import type {ProjectSetupState} from '@plunk/types';
import {Button, IconSpinner, Skeleton} from '@plunk/ui';
import {CircleAlert, CircleCheck, Send} from 'lucide-react';
import type {ReactNode} from 'react';

import {useActiveProject} from '../../lib/contexts/ActiveProjectProvider';
import {useDomains} from '../../lib/hooks/useDomains';
import {useProjectSetupState} from '../../lib/hooks/useProjectSetupState';
import {useUser} from '../../lib/hooks/useUser';
import {network} from '../../lib/network';
import {FieldMessage} from '../FieldMessage';
import {useRequest} from '../useRequest';

import {apiSnippets} from './apiSnippets';
import {CodeTabs} from './CodeTabs';

/** The first email, written and addressed: send it to yourself, then see whether it arrived. */
export function FirstEmail() {
  const {activeProject} = useActiveProject();
  const {domains} = useDomains(activeProject?.id);
  const {data: user} = useUser();
  const {setupState, refresh} = useProjectSetupState(activeProject?.id, {poll: true});
  const request = useRequest();

  if (!domains || !user || !setupState) return <Skeleton className="h-28 rounded-lg" />;

  const domain = domains.find(({verified}) => verified)?.domain;
  if (!domain) {
    return <p className="text-sm text-neutral-600">You can send it as soon as your domain is verified.</p>;
  }

  const email = firstEmail(domain);

  const send = () =>
    request.send(async () => {
      await network.fetch<{id: string}, typeof EmailSchemas.first>('POST', '/emails/first', {domain});
      await refresh();
    }, 'Couldn’t send the email. Try again.');

  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-[4rem_minmax(0,1fr)] gap-y-1.5 text-sm">
        <Line label="From">{email.from}</Line>
        <Line label="To">{user.email}</Line>
        <Line label="Subject">{email.subject}</Line>
      </dl>
      <SendStatus status={setupState.latestEmailStatus} isBusy={request.isBusy} onSend={() => void send()} />
      {request.error && <FieldMessage error={request.error} />}
    </div>
  );
}

function Line({label, children}: {label: string; children: ReactNode}) {
  return (
    <>
      <dt className="text-neutral-500">{label}</dt>
      <dd className="break-words text-neutral-900">{children}</dd>
    </>
  );
}

function SendStatus({
  status,
  isBusy,
  onSend,
}: {
  status: ProjectSetupState['latestEmailStatus'];
  isBusy: boolean;
  onSend: () => void;
}) {
  if (isBusy || status === 'PENDING' || status === 'SENDING') {
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-neutral-700">
        <IconSpinner size="sm" />
        Sending…
      </p>
    );
  }

  switch (status) {
    case 'SENT':
      return (
        <p role="status" className="flex items-center gap-2 text-sm text-neutral-700">
          <IconSpinner size="sm" />
          Sent. Waiting for the receiving mail server to confirm it.
        </p>
      );
    case 'DELIVERED':
    case 'OPENED':
    case 'CLICKED':
      return (
        <div role="status" className="flex items-start gap-2 text-sm">
          <CircleCheck aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />
          <div>
            <p className="font-medium text-neutral-900">Delivered. Your project is sending email.</p>
            <p className="text-neutral-600">Not in the inbox? Look in the spam folder.</p>
          </div>
        </div>
      );
    case 'BOUNCED':
    case 'COMPLAINED':
    case 'FAILED':
      return (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p role="alert" className="flex items-start gap-2 text-sm text-neutral-900">
            <CircleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            {status === 'FAILED'
              ? 'The last email couldn’t be sent.'
              : 'The receiving mail server refused the last email.'}
          </p>
          <SendButton onClick={onSend}>Send again</SendButton>
        </div>
      );
    default:
      return <SendButton onClick={onSend}>Send it to me</SendButton>;
  }
}

function SendButton({onClick, children}: {onClick: () => void; children: ReactNode}) {
  return (
    <Button size="sm" onClick={onClick}>
      <Send />
      {children}
    </Button>
  );
}

/** The same send from code, with the user's own domain and address filled in. */
export function SendFromCode({apiKey = 'YOUR_SECRET_KEY'}: {apiKey?: string}) {
  const {activeProject} = useActiveProject();
  const {domains} = useDomains(activeProject?.id);
  const {data: user} = useUser();
  const domain = (domains?.find(({verified}) => verified) ?? domains?.[0])?.domain;

  return (
    <CodeTabs
      snippets={apiSnippets('/v1/send', apiKey, {
        to: user?.email ?? 'you@example.com',
        subject: 'Hello from Plunk',
        body: '<p>Your first email is live.</p>',
        from: firstEmail(domain ?? 'yourdomain.com').from,
      })}
    />
  );
}
