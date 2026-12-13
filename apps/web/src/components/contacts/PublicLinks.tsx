import {Button, Card, CardContent, CardHeader, CardTitle} from '@plunk/ui';
import {Check, Copy, ExternalLink, type LucideIcon, Settings} from 'lucide-react';
import {toast} from 'sonner';

import {useCopy} from '../../lib/hooks/useCopy';
import {type PublicPage, publicPageUrl} from '../../lib/publicPages';
import {CopiedSwap} from '../CopiedSwap';

const PAGES: {page: PublicPage; label: string; linkName: string; icon: LucideIcon}[] = [
  {page: 'subscribe', label: 'Subscribe page', linkName: 'Subscribe link', icon: ExternalLink},
  {page: 'unsubscribe', label: 'Unsubscribe page', linkName: 'Unsubscribe link', icon: ExternalLink},
  {page: 'manage', label: 'Manage preferences', linkName: 'Manage preferences link', icon: Settings},
];

function PublicLink({contactId, page, label, linkName, icon: Icon}: (typeof PAGES)[number] & {contactId: string}) {
  const {copied, copy} = useCopy();

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-neutral-700">{label}</p>
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          className="flex-1 justify-start text-xs"
          onClick={() => window.open(publicPageUrl(page, contactId), '_blank')}
        >
          <Icon />
          Open
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="overflow-hidden"
          aria-label={`Copy ${linkName.toLowerCase()}`}
          onClick={() =>
            void copy(publicPageUrl(page, contactId)).then(ok => ok && toast.success(`${linkName} copied to clipboard`))
          }
        >
          <CopiedSwap copied={copied} idle={<Copy />} done={<Check className="text-green-600" />} />
        </Button>
      </div>
    </div>
  );
}

/** The contact's own subscribe, unsubscribe and preferences pages, to open or share. */
export function PublicLinks({contactId}: {contactId: string}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Public links</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {PAGES.map(page => (
          <PublicLink key={page.page} contactId={contactId} {...page} />
        ))}
      </CardContent>
    </Card>
  );
}
