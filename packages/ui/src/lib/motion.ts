import type {Transition} from 'framer-motion';

/** Same curve as `--ease-out-quint` in apps/web globals.css: decelerates into place, no overshoot. */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const;

/** Icon swaps and other instant feedback. */
export const transitionFast: Transition = {duration: 0.15, ease: EASE_OUT};

/** Routine in-flow state changes: status messages, banners, list rows. */
export const transitionBase: Transition = {duration: 0.2, ease: EASE_OUT};
