import React from 'react';

import {
  FeaturePage,
  InboundAddressesPicture,
  InboundContactPicture,
  InboundForwardPicture,
  InboundHeroPicture,
  InboundReplyPicture,
  InboundRoutePicture,
} from '../../components';
import {inboundEmail} from '../../content/feature-pages/inbound-email';

export default function InboundEmailFeature() {
  return (
    <FeaturePage
      content={inboundEmail}
      hero={<InboundHeroPicture />}
      pictures={{
        addresses: <InboundAddressesPicture />,
        contact: <InboundContactPicture />,
        reply: <InboundReplyPicture />,
        forward: <InboundForwardPicture />,
        route: <InboundRoutePicture />,
      }}
    />
  );
}
