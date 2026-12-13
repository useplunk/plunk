import {cn, Tooltip, TooltipContent, TooltipTrigger} from '@plunk/ui';
import type {ReactNode} from 'react';

import {formatExactTime, formatRelativeTime} from '../lib/format';

interface DateTooltipProps {
  date: Date | string;
  /** Words before the exact time in the tooltip, e.g. "Member count recalculated". */
  note?: string;
  className?: string;
  /** What is shown in place of the plain relative time. */
  children?: ReactNode;
}

/** A relative time that gives the exact moment on hover. */
export function DateTooltip({date, note, className, children}: DateTooltipProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <time dateTime={new Date(date).toISOString()} className={cn('cursor-help whitespace-nowrap', className)}>
          {children ?? formatRelativeTime(date)}
        </time>
      </TooltipTrigger>
      <TooltipContent>
        {note && `${note} `}
        {formatExactTime(date)}
      </TooltipContent>
    </Tooltip>
  );
}
