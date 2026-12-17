import {cn} from '@plunk/ui';
import type {ReactNode} from 'react';

interface CopiedSwapProps {
  copied: boolean;
  idle: ReactNode;
  done: ReactNode;
  className?: string;
}

const layer = '[grid-area:1/1] transition-[opacity,scale,filter] duration-150 ease-out-quint';
const shown = 'opacity-100 scale-100 blur-none';
const hidden = 'opacity-0 motion-safe:scale-50 blur-[2px]';

/**
 * Cross-fades a copy control's idle content with its "copied" confirmation.
 *
 * Both states sit in the same grid cell, so the swap starts on the click (no waiting for the
 * old icon to leave), reverses cleanly if the state flips mid-way, and the control keeps the
 * width of its wider state instead of resizing.
 */
export function CopiedSwap({copied, idle, done, className}: CopiedSwapProps) {
  return (
    <span className={cn('inline-grid place-items-center', className)}>
      <span aria-hidden={copied} className={cn(layer, copied ? hidden : shown)}>
        {idle}
      </span>
      <span aria-hidden={!copied} className={cn(layer, copied ? shown : hidden)}>
        {done}
      </span>
    </span>
  );
}
