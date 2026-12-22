import React from 'react';

import {
  FeaturePage,
  McpAccessPicture,
  McpConnectPicture,
  McpHeroPicture,
  McpStatusPicture,
  McpWaitPicture,
  McpWorkflowPicture,
} from '../../components';
import {mcp} from '../../content/feature-pages/mcp';

export default function MCPFeature() {
  return (
    <FeaturePage
      content={mcp}
      hero={<McpHeroPicture />}
      pictures={{
        wait: <McpWaitPicture />,
        status: <McpStatusPicture />,
        access: <McpAccessPicture />,
        workflow: <McpWorkflowPicture />,
        connect: <McpConnectPicture />,
      }}
    />
  );
}
