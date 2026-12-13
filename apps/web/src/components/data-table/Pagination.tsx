import {Button, cn} from '@plunk/ui';
import {ChevronLeft, ChevronRight} from 'lucide-react';

export interface PaginationProps {
  /** Which rows are on screen, e.g. "Showing 1 to 20 of 45 templates". */
  summary?: string;
  page?: number;
  /** Left out for cursor lists, which can't number their last page. */
  totalPages?: number;
  /** Undefined when there is nothing that way. */
  onPrevious?: () => void;
  onNext?: () => void;
  isLoading?: boolean;
  className?: string;
}

/** Renders nothing for a list that fits on one page. */
export function Pagination({summary, page, totalPages, onPrevious, onNext, isLoading, className}: PaginationProps) {
  if (!onPrevious && !onNext) return null;

  const position = totalPages ? `Page ${page} of ${totalPages}` : undefined;

  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-x-4 gap-y-2', className)}>
      <p className="text-sm text-neutral-500 tabular-nums">{summary ?? position}</p>
      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onPrevious} disabled={!onPrevious || isLoading}>
          <ChevronLeft />
          Previous
        </Button>
        {summary && position && <span className="text-sm text-neutral-700 tabular-nums">{position}</span>}
        <Button type="button" variant="outline" size="sm" onClick={onNext} disabled={!onNext || isLoading}>
          Next
          <ChevronRight />
        </Button>
      </div>
    </div>
  );
}
