import {EASE_OUT} from '@plunk/ui';
import {animate, motion, useMotionValue, useReducedMotion, useTransform} from 'framer-motion';
import {useEffect} from 'react';

import {formatCount} from '../lib/format';

interface AnimatedNumberProps {
  value: number;
  format?: (n: number) => string;
}

/**
 * A figure that counts from its previous value to its new one instead of snapping.
 *
 * The count means "this value just moved" (a campaign sending, live stats refreshing), so it
 * only runs on change. On mount the figure shows its value straight away: counting up from 0
 * on every visit would make readers wait to read a number that did not change.
 * Readers who asked for less motion always get the final value immediately.
 */
export function AnimatedNumber({value, format = n => formatCount(Math.round(n))}: AnimatedNumberProps) {
  const reduceMotion = useReducedMotion();
  const motionValue = useMotionValue(value);
  const text = useTransform(motionValue, latest => format(latest));

  useEffect(() => {
    if (reduceMotion || motionValue.get() === value) {
      motionValue.set(value);
      return;
    }

    const controls = animate(motionValue, value, {duration: 0.6, ease: EASE_OUT});
    return () => controls.stop();
  }, [value, motionValue, reduceMotion]);

  return <motion.span>{text}</motion.span>;
}
