import React from 'react';

import {
  FeaturePage,
  EditorCopyPicture,
  EditorHeroPicture,
  EditorHtmlPicture,
  EditorPreviewPicture,
  EditorVersionsPicture,
} from '../../components';
import {emailEditor} from '../../content/feature-pages/email-editor';

export default function EmailEditorFeature() {
  return (
    <FeaturePage
      content={emailEditor}
      hero={<EditorHeroPicture />}
      pictures={{
        html: <EditorHtmlPicture />,
        copy: <EditorCopyPicture />,
        preview: <EditorPreviewPicture />,
        versions: <EditorVersionsPicture />,
      }}
    />
  );
}
