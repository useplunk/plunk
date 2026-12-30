import React from 'react';

import {
  FeaturePage,
  ScheduleHoldPicture,
  ScheduleMovePicture,
  ScheduleScopePicture,
  ScheduleSkippedPicture,
  ScheduleWorkflowPicture,
  SchedulingHeroPicture,
} from '../../components';
import {schedulingAndThrottling} from '../../content/feature-pages/scheduling-and-throttling';

export default function SchedulingAndThrottlingFeature() {
  return (
    <FeaturePage
      content={schedulingAndThrottling}
      hero={<SchedulingHeroPicture />}
      pictures={{
        hold: <ScheduleHoldPicture />,
        move: <ScheduleMovePicture />,
        skipped: <ScheduleSkippedPicture />,
        scope: <ScheduleScopePicture />,
        workflow: <ScheduleWorkflowPicture />,
      }}
    />
  );
}
