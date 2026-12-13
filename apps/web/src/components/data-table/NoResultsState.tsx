import {Button, EmptyState} from '@plunk/ui';
import {FilterX} from 'lucide-react';
import type {LucideIcon} from 'lucide-react';

interface NoResultsStateProps {
  /** The page's own icon. */
  icon: LucideIcon;
  /** Plural, e.g. "templates". */
  itemNoun: string;
  /** Resets the search and every filter. */
  onClear: () => void;
}

/**
 * Distinct "no results match your filters" state for the list pages. Separate
 * from the first-run "No X yet" empty state: this one only shows when the user
 * HAS items but the current search and filters match none, and it always
 * offers a one-click "Clear filters" recovery so the user is never stuck behind
 * a filter that emptied the list.
 */
export function NoResultsState({icon, itemNoun, onClear}: NoResultsStateProps) {
  return (
    <EmptyState
      icon={icon}
      title="No results match your filters"
      description={`No ${itemNoun} match the current search and filters. Try adjusting or clearing them.`}
      action={
        <Button type="button" variant="outline" onClick={onClear}>
          <FilterX className="h-4 w-4" />
          Clear filters
        </Button>
      }
    />
  );
}
