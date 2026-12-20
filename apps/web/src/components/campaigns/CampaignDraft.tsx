import type {Campaign} from '@plunk/db';
import type {CampaignListItem} from '@plunk/types';
import type {CampaignSchemas} from '@plunk/shared';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItemWithDescription,
  DropdownMenuTrigger,
  StickySaveBar,
} from '@plunk/ui';
import {Archive, ArchiveRestore, CalendarClock, ChevronDown, Save, Send, TestTube, Trash2, Users} from 'lucide-react';
import {useRouter} from 'next/router';
import {useState} from 'react';

import {campaignFormOf, campaignPayload} from '../../lib/campaignForm';
import {pluralize} from '../../lib/format';
import {useEditForm} from '../../lib/hooks/useEditForm';
import {network} from '../../lib/network';
import {DeleteDialog} from '../DeleteDialogs';
import {EmailFormFields} from '../EmailFormFields';
import {PageHeader} from '../PageHeader';

import {CampaignAudienceFields} from './CampaignAudienceFields';
import {CampaignStatusBadge} from './CampaignStatusBadge';
import {ScheduleDialog, SendNowDialog, TestEmailDialog} from './SendCampaignDialogs';

/** A campaign that can still be changed: its editor, and the ways to send it. */
export function CampaignDraft({
  campaign,
  refresh,
  onSetArchived,
}: {
  campaign: CampaignListItem;
  refresh: () => Promise<unknown>;
  onSetArchived: (archived: boolean) => void;
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<'test' | 'send' | 'schedule' | 'delete' | null>(null);
  const closeDialog = (open: boolean) => !open && setDialog(null);

  const {form, set, isDirty, isSaving, submit, saveStatus} = useEditForm({
    saved: campaignFormOf(campaign),
    save: async next => {
      await network.fetch<Campaign, typeof CampaignSchemas.update>(
        'PUT',
        `/campaigns/${campaign.id}`,
        campaignPayload(next),
      );
      await refresh();
    },
    failedText: 'Couldn’t save the campaign. Try again.',
  });

  // The API sends what is stored, and the dialogs show it, so store the edits first.
  const openSend = async (next: 'test' | 'send' | 'schedule') => {
    if (!isDirty || (await submit())) setDialog(next);
  };

  return (
    <>
      <form
        onSubmit={e => {
          e.preventDefault();
          void submit();
        }}
        className={`space-y-6 ${isDirty ? 'pb-32' : ''}`}
      >
        <div className="space-y-4">
          <PageHeader
            backHref="/campaigns"
            title={campaign.name}
            badge={<CampaignStatusBadge status={campaign.status} />}
            description="Not sent yet. Edit freely."
          />
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex-1 text-xs sm:text-sm">
              {saveStatus === 'idle' && <span className="text-neutral-500">All changes saved</span>}
              {saveStatus === 'dirty' && <span className="text-amber-600">Unsaved changes</span>}
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="destructive"
                onClick={() => setDialog('delete')}
                className="flex-1 sm:flex-none"
              >
                <Trash2 />
                <span className="hidden sm:inline">Delete</span>
              </Button>
              <Button type="submit" disabled={!isDirty || isSaving} variant="outline" className="flex-1 sm:flex-none">
                <Save />
                {isSaving ? 'Saving…' : 'Save'}
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" disabled={isSaving} className="flex-1 sm:flex-none">
                    <Send />
                    <span className="hidden sm:inline">Send</span>
                    <ChevronDown />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-72">
                  <DropdownMenuItemWithDescription
                    icon={TestTube}
                    title="Send test email"
                    description="Preview in your inbox before sending"
                    onSelect={() => void openSend('test')}
                  />
                  <DropdownMenuItemWithDescription
                    icon={Send}
                    title="Send now"
                    description="Send immediately to all recipients"
                    onSelect={() => void openSend('send')}
                  />
                  <DropdownMenuItemWithDescription
                    icon={CalendarClock}
                    title="Schedule for later"
                    description="Choose a specific date and time"
                    onSelect={() => void openSend('schedule')}
                  />
                  <DropdownMenuItemWithDescription
                    icon={campaign.archived ? ArchiveRestore : Archive}
                    title={campaign.archived ? 'Restore draft' : 'Archive draft'}
                    description={
                      campaign.archived
                        ? 'Put it back on the campaigns list'
                        : 'Hide it from the campaigns list without deleting it'
                    }
                    onSelect={() => onSetArchived(!campaign.archived)}
                  />
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>

        {/* Audience — surfaced first because Send lives in the header.
            Users need to see who/how many before pressing Send. */}
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
            <div>
              <CardTitle>Audience</CardTitle>
              <CardDescription>Who will receive this campaign when you send</CardDescription>
            </div>
            {campaign.totalRecipients > 0 && (
              <div className="flex items-center gap-2 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-1.5 shrink-0">
                <Users className="h-4 w-4 text-neutral-500" />
                <span className="text-sm font-semibold text-neutral-900 tabular-nums">
                  {pluralize(campaign.totalRecipients, 'recipient')}
                </span>
              </div>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            <CampaignAudienceFields form={form} set={set} />
            {campaign.totalRecipients > 0 && (
              <p className="text-xs text-neutral-500">
                Recalculated at send time. Final count may differ if contacts{' '}
                {form.type === 'TRANSACTIONAL'
                  ? 'are added or removed, or segment membership changes.'
                  : 'subscribe, unsubscribe, or segment membership changes.'}
              </p>
            )}
          </CardContent>
        </Card>

        <EmailFormFields
          kind="campaign"
          form={form}
          set={set}
          segmentId={form.audienceType === 'SEGMENT' ? form.segmentId || undefined : undefined}
        />
      </form>

      <StickySaveBar status={saveStatus} onSave={() => void submit()} />

      <TestEmailDialog campaign={campaign} open={dialog === 'test'} onOpenChange={closeDialog} />
      <SendNowDialog campaign={campaign} open={dialog === 'send'} onOpenChange={closeDialog} onSent={refresh} />
      <ScheduleDialog campaign={campaign} open={dialog === 'schedule'} onOpenChange={closeDialog} onSent={refresh} />
      <DeleteDialog
        kind="campaign"
        item={dialog === 'delete' ? {id: campaign.id, label: campaign.name} : null}
        onClose={() => setDialog(null)}
        onDeleted={() => void router.push('/campaigns')}
      />
    </>
  );
}
