import React from 'react';

import {
  FeaturePage,
  SegmentAudiencePicture,
  SegmentEntryPicture,
  SegmentFiltersPicture,
  SegmentGroupsPicture,
  SegmentHeroPicture,
  SegmentStaticPicture,
} from '../../components';
import {segments} from '../../content/feature-pages/segments';

export default function SegmentsFeature() {
  return (
    <FeaturePage
      content={segments}
      hero={<SegmentHeroPicture />}
      pictures={{
        filters: <SegmentFiltersPicture />,
        entry: <SegmentEntryPicture />,
        audience: <SegmentAudiencePicture />,
        groups: <SegmentGroupsPicture />,
        static: <SegmentStaticPicture />,
      }}
    />
  );
}
