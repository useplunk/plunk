import type {CampaignListItem} from '@plunk/types';
import {Card, CardContent, LoadingState} from '@plunk/ui';
import {NextSeo} from '../../components/NextSeo';
import {useRouter} from 'next/router';
import {useEffect, useState} from 'react';
import {toast} from 'sonner';
import useSWR from 'swr';

import {DashboardLayout} from '../../components/DashboardLayout';
import {CampaignDraft} from '../../components/campaigns/CampaignDraft';
import {CampaignReport} from '../../components/campaigns/CampaignReport';
import {errorText, network} from '../../lib/network';

export default function CampaignDetailsPage() {
  const router = useRouter();
  const {id} = router.query;

  // Set when a cancel comes back still CANCELLED but with its revert queued: the
  // unsent emails are being cleared in the background and the campaign becomes a draft
  // when that finishes. Polled rather than pushed, and given up on after a while --
  // clearing a million rows outruns any sensible poll, and the page is correct either
  // way once it is reloaded.
  const [revertPending, setRevertPending] = useState(false);

  const {
    data: campaign,
    mutate,
    isLoading,
  } = useSWR<{data: CampaignListItem}>(id ? `/campaigns/${id}` : null, {
    revalidateOnFocus: false,
    refreshInterval: revertPending ? 5000 : 0,
    onSuccess: ({data}) => {
      if (revertPending && data.status === 'DRAFT') {
        setRevertPending(false);
        toast.success('Campaign returned to draft');
      }
    },
  });

  // Give up if it is taking longer than a poll is worth -- a very large cleanup finishes long
  // after the user has moved on, and the next page load shows the truth regardless.
  useEffect(() => {
    if (!revertPending) return;
    const giveUp = setTimeout(() => setRevertPending(false), 2 * 60 * 1000);
    return () => clearTimeout(giveUp);
  }, [revertPending]);

  // No confirmation: archiving destroys nothing, and the page stays on the campaign afterwards.
  const setArchived = async (archived: boolean) => {
    try {
      await network.fetch('POST', `/campaigns/${id}/${archived ? 'archive' : 'unarchive'}`);
      toast.success(archived ? 'Campaign archived' : 'Campaign restored');
      void mutate();
    } catch (error) {
      toast.error(errorText(error, `Couldn’t ${archived ? 'archive' : 'restore'} the campaign. Try again.`));
    }
  };

  if (!campaign) {
    return (
      <DashboardLayout>
        {isLoading || !id ? (
          <LoadingState />
        ) : (
          <Card>
            <CardContent className="py-12 text-center">
              <p className="text-neutral-500">Campaign not found</p>
            </CardContent>
          </Card>
        )}
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <NextSeo title={campaign.data.name} />
      {campaign.data.status === 'DRAFT' ? (
        <CampaignDraft
          key={campaign.data.id}
          campaign={campaign.data}
          refresh={() => mutate()}
          onSetArchived={archived => void setArchived(archived)}
        />
      ) : (
        <CampaignReport
          key={campaign.data.id}
          campaign={campaign.data}
          onSetArchived={archived => void setArchived(archived)}
          onCancelled={pending => {
            setRevertPending(pending);
            void mutate();
          }}
        />
      )}
    </DashboardLayout>
  );
}
