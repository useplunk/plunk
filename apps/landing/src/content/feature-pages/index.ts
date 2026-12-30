import type {Feature} from '../features';

import {campaigns} from './campaigns';
import {emailEditor} from './email-editor';
import {inboundEmail} from './inbound-email';
import {mcp} from './mcp';
import {schedulingAndThrottling} from './scheduling-and-throttling';
import {segments} from './segments';
import {smtp} from './smtp';
import {transactionalEmail} from './transactional-email';
import type {FeaturePageContent} from './types';
import {workflows} from './workflows';

export type {FeaturePageContent} from './types';

/** Every feature page's words, by slug; a feature without them does not type-check. */
export const FEATURE_PAGES: Record<Feature['slug'], FeaturePageContent> = {
  'transactional-email': transactionalEmail,
  'scheduling-and-throttling': schedulingAndThrottling,
  'campaigns': campaigns,
  'workflows': workflows,
  'segments': segments,
  'email-editor': emailEditor,
  'inbound-email': inboundEmail,
  'smtp': smtp,
  'mcp': mcp,
};
