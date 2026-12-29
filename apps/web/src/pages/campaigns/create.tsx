import type {CampaignSchemas} from '@plunk/shared';
import {Button, Card, CardContent, CardHeader, CardTitle, LoadingState} from '@plunk/ui';
import {NextSeo} from '../../components/NextSeo';
import Link from 'next/link';
import {useRouter} from 'next/router';
import {type FormEvent, useState} from 'react';
import {toast} from 'sonner';
import useSWRImmutable from 'swr/immutable';

import {DashboardLayout} from '../../components/DashboardLayout';
import {EmailFormFields} from '../../components/EmailFormFields';
import {PageHeader} from '../../components/PageHeader';
import {CampaignAudienceFields} from '../../components/campaigns/CampaignAudienceFields';
import {type CampaignForm, campaignPayload, EMPTY_CAMPAIGN, missingCampaignField} from '../../lib/campaignForm';
import {loadCampaignSource} from '../../lib/campaignSource';
import {errorText, network} from '../../lib/network';

export default function CreateCampaignPage() {
  const router = useRouter();
  const {data: source, error} = useSWRImmutable(
    router.isReady ? ['campaign-source', router.asPath] : null,
    () => loadCampaignSource(router.query),
    {
      shouldRetryOnError: false,
      onError: () => toast.error('Couldn’t load what to start from. You can still write the campaign from scratch.'),
    },
  );

  return (
    <>
      <NextSeo title="Create campaign" />
      <DashboardLayout>
        <div className="space-y-6">
          <PageHeader
            backHref="/campaigns"
            title="Create campaign"
            description="A one-off email sent to a list of contacts."
          />
          {source === undefined && !error ? <LoadingState /> : <CreateCampaignForm source={source ?? null} />}
        </div>
      </DashboardLayout>
    </>
  );
}

function CreateCampaignForm({source}: {source: Partial<CampaignForm> | null}) {
  const router = useRouter();
  const [form, setForm] = useState<CampaignForm>({...EMPTY_CAMPAIGN, ...source});
  const [isSaving, setIsSaving] = useState(false);
  const set = (patch: Partial<CampaignForm>) => setForm(current => ({...current, ...patch}));

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    const missing = missingCampaignField(form);
    if (missing) {
      toast.error(missing);
      return;
    }

    setIsSaving(true);
    try {
      const {data} = await network.fetch<{data: {id: string}}, typeof CampaignSchemas.create>(
        'POST',
        '/campaigns',
        {...campaignPayload(form), description: form.description || undefined},
      );
      toast.success('Campaign created');
      void router.push(`/campaigns/${data.id}`);
    } catch (error) {
      toast.error(errorText(error, 'Couldn’t create the campaign. Try again.'));
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <EmailFormFields
        kind="campaign"
        form={form}
        set={set}
        segmentId={form.audienceType === 'SEGMENT' ? form.segmentId || undefined : undefined}
      />

      <Card>
        <CardHeader>
          <CardTitle>Audience</CardTitle>
        </CardHeader>
        <CardContent>
          <CampaignAudienceFields form={form} set={set} />
        </CardContent>
      </Card>

      <div className="flex justify-end gap-3">
        <Button asChild variant="outline">
          <Link href="/campaigns">Cancel</Link>
        </Button>
        <Button type="submit" disabled={isSaving}>
          {isSaving ? 'Creating…' : 'Create campaign'}
        </Button>
      </div>
    </form>
  );
}
