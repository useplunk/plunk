import type {Campaign, CampaignStatus} from '@plunk/db';
import {ConfirmDialog} from '@plunk/ui';
import {CircleStop} from 'lucide-react';
import {useState} from 'react';
import {toast} from 'sonner';

import {pluralize} from '../../lib/format';
import {errorText, network} from '../../lib/network';

/**
 * Cancelling has two very different outcomes, and the dialog has to name the one the user is about
 * to get. A campaign with nothing sent comes back as an editable draft; once a single email is away
 * the record is frozen for good. The sent count is behind the send, so while a campaign is in flight
 * this promises only what is certain -- already-delivered copies cannot be recalled.
 */
function cancelCopy(status: CampaignStatus, sentCount: number) {
  if (status === 'SCHEDULED') {
    return {
      title: 'Stop this campaign?',
      description: 'Nothing has been sent yet, so the campaign returns to draft and stays editable.',
      confirmText: 'Stop campaign',
    };
  }
  if (sentCount === 0) {
    return {
      title: 'Stop this campaign?',
      description:
        'Sending stops now. If nothing has gone out yet the campaign returns to draft; any contact who already received it keeps their copy.',
      confirmText: 'Stop campaign',
    };
  }
  return {
    title: 'Cancel this campaign?',
    description: `Sending stops now. The ${pluralize(sentCount, 'contact')} who already received it keep their copy, and the campaign is permanently cancelled.`,
    confirmText: 'Cancel campaign',
  };
}

export function CancelCampaignDialog({
  campaign,
  sentCount,
  onClose,
  onCancelled,
}: {
  /** The dialog is open while this is set. */
  campaign: Pick<Campaign, 'id' | 'status'> | null;
  sentCount: number;
  onClose: () => void;
  /** `revertPending`: the unsent emails are still being cleared before it becomes a draft. */
  onCancelled: (revertPending: boolean) => void;
}) {
  // Keeps the text while the dialog fades out.
  const [shown, setShown] = useState(campaign);
  if (campaign && campaign !== shown) setShown(campaign);

  const handleCancel = async () => {
    if (!campaign) return;
    try {
      // Three outcomes, and the confirmation reports the one that happened rather than
      // asserting a cancellation: straight back to draft, cancelled for good, or
      // stopped with the revert still draining in the background.
      const {data, revertPending = false} = await network.fetch<{
        data: {status: CampaignStatus};
        revertPending?: boolean;
      }>('POST', `/campaigns/${campaign.id}/cancel`);
      toast.success(
        revertPending
          ? 'Campaign stopped. Clearing its unsent emails, then it returns to draft.'
          : data.status === 'DRAFT'
            ? 'Campaign stopped and returned to draft'
            : 'Campaign canceled',
      );
      onCancelled(revertPending);
    } catch (error) {
      toast.error(errorText(error, 'Couldn’t cancel the campaign. Try again.'));
    }
  };

  return (
    <ConfirmDialog
      {...cancelCopy(shown?.status ?? 'SENDING', sentCount)}
      open={campaign !== null}
      onOpenChange={open => !open && onClose()}
      onConfirm={handleCancel}
      cancelText="Keep sending"
      icon={CircleStop}
      variant="destructive"
    />
  );
}
