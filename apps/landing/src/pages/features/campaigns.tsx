import React from 'react';

import {
  FeaturePage,
  CampaignApiPicture,
  CampaignAudiencePicture,
  CampaignFooterPicture,
  CampaignHeroPicture,
  CampaignLossPicture,
  CampaignSchedulePicture,
} from '../../components';
import {campaigns} from '../../content/feature-pages/campaigns';

export default function CampaignsFeature() {
  return (
    <FeaturePage
      content={campaigns}
      hero={<CampaignHeroPicture />}
      pictures={{
        audience: <CampaignAudiencePicture />,
        schedule: <CampaignSchedulePicture />,
        footer: <CampaignFooterPicture />,
        loss: <CampaignLossPicture />,
        api: <CampaignApiPicture />,
      }}
    />
  );
}
