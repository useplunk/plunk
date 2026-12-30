import React from 'react';

import {
  FeaturePage,
  SmtpAttachmentPicture,
  SmtpClientsPicture,
  SmtpHeroPicture,
  SmtpKeyPicture,
  SmtpTrackingPicture,
} from '../../components';
import {smtp} from '../../content/feature-pages/smtp';

export default function SmtpFeature() {
  return (
    <FeaturePage
      content={smtp}
      hero={<SmtpHeroPicture />}
      pictures={{
        tracking: <SmtpTrackingPicture />,
        key: <SmtpKeyPicture />,
        attachment: <SmtpAttachmentPicture />,
        clients: <SmtpClientsPicture />,
      }}
    />
  );
}
