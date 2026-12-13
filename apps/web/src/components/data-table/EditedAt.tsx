import {formatRelativeTime} from '../../lib/format';
import {DateTooltip} from '../DateTooltip';

export function EditedAt({date, className}: {date: Date | string; className?: string}) {
  return (
    <DateTooltip date={date} className={className}>
      Edited {formatRelativeTime(date)}
    </DateTooltip>
  );
}
