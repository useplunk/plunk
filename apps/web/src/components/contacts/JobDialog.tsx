import {ConfirmDialog, Dialog, DialogContent} from '@plunk/ui';
import {EyeOff} from 'lucide-react';
import {type ReactNode, useState} from 'react';

/** A dialog around a background job. Closing it while the job runs asks first. */
export function JobDialog({
  open,
  onOpenChange,
  isRunning,
  closeWarning,
  className,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isRunning: boolean;
  closeWarning: {title: string; description: string; confirmText: string};
  className?: string;
  children: (close: () => void) => ReactNode;
}) {
  const [confirming, setConfirming] = useState(false);
  const close = () => (isRunning ? setConfirming(true) : onOpenChange(false));

  return (
    <>
      <Dialog open={open} onOpenChange={next => (next ? onOpenChange(true) : close())}>
        <DialogContent className={className}>{children(close)}</DialogContent>
      </Dialog>
      <ConfirmDialog
        {...closeWarning}
        open={confirming}
        onOpenChange={setConfirming}
        onConfirm={() => onOpenChange(false)}
        cancelText="Keep watching"
        icon={EyeOff}
      />
    </>
  );
}
