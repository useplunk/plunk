import {cn} from '../../lib';
import {IconSpinner} from '../atoms';

interface LoadingStateProps {
  message?: string;
  className?: string;
}

export function LoadingState({message, className}: LoadingStateProps) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-4 py-12', className)}>
      <IconSpinner />
      {message && <p className="text-sm text-neutral-500">{message}</p>}
    </div>
  );
}
