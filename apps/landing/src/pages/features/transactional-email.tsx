import React from 'react';

import {
  FeaturePage,
  TransactionalBouncePicture,
  TransactionalHeroPicture,
  TransactionalLaterPicture,
  TransactionalRecordPicture,
  TransactionalRetryPicture,
  TransactionalUnsubscribedPicture,
} from '../../components';
import {transactionalEmail} from '../../content/feature-pages/transactional-email';

export default function TransactionalEmailFeature() {
  return (
    <FeaturePage
      content={transactionalEmail}
      hero={<TransactionalHeroPicture />}
      pictures={{
        record: <TransactionalRecordPicture />,
        retry: <TransactionalRetryPicture />,
        later: <TransactionalLaterPicture />,
        bounce: <TransactionalBouncePicture />,
        unsubscribed: <TransactionalUnsubscribedPicture />,
      }}
    />
  );
}
