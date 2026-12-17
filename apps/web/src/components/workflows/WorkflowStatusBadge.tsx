import {Badge} from '@plunk/ui';

export function WorkflowStatusBadge({enabled}: {enabled: boolean}) {
  return (
    <Badge variant={enabled ? 'success' : 'neutral'} className="shrink-0">
      {enabled ? 'Active' : 'Disabled'}
    </Badge>
  );
}
