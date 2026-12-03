import {EASE_OUT} from '@plunk/ui';
import {animate, motion, useMotionValue, useReducedMotion, useTransform} from 'framer-motion';
import {useEffect} from 'react';

interface AnimatedNumberProps {
  value: number;
  /** Defaults to a locale-grouped integer. */
  format?: (n: number) => string;
  className?: string;
}

/**
 * A figure that counts from its previous value to its new one instead of snapping.
 *
 * The count means "this value just moved" (a campaign sending, live stats refreshing), so it
 * only runs on change. On mount the figure shows its value straight away: counting up from 0
 * on every visit would make readers wait to read a number that did not change.
 * Readers who asked for less motion always get the final value immediately.
 */
export function AnimatedNumber({value, format, className}: AnimatedNumberProps) {
  const reduceMotion = useReducedMotion();
  const motionValue = useMotionValue(value);
  const rounded = useTransform(motionValue, latest =>
    format ? format(Math.round(latest)) : Math.round(latest).toLocaleString(),
  );

  useEffect(() => {
    if (reduceMotion || motionValue.get() === value) {
      motionValue.set(value);
      return;
    }

    const controls = animate(motionValue, value, {duration: 0.6, ease: EASE_OUT});
    return () => controls.stop();
  }, [value, motionValue, reduceMotion]);

  return <motion.span className={className}>{rounded}</motion.span>;
}
