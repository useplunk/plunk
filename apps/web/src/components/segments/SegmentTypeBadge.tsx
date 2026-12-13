import type {Segment} from '@plunk/db';
import {Badge} from '@plunk/ui';

export function SegmentTypeBadge({type}: {type: Segment['type']}) {
  return (
    <Badge variant={type === 'STATIC' ? 'neutral' : 'default'} className="shrink-0">
      {type === 'STATIC' ? 'Static' : 'Dynamic'}
    </Badge>
  );
}
