import React from 'react';

import {
  FeaturePage,
  WorkflowEventPicture,
  WorkflowExitPicture,
  WorkflowHeroPicture,
  WorkflowRunsPicture,
  WorkflowSegmentPicture,
  WorkflowWebhookPicture,
} from '../../components';
import {workflows} from '../../content/feature-pages/workflows';

export default function WorkflowsFeature() {
  return (
    <FeaturePage
      content={workflows}
      hero={<WorkflowHeroPicture />}
      pictures={{
        event: <WorkflowEventPicture />,
        exit: <WorkflowExitPicture />,
        webhook: <WorkflowWebhookPicture />,
        runs: <WorkflowRunsPicture />,
        segment: <WorkflowSegmentPicture />,
      }}
    />
  );
}
