'use client';

import {watchTheme} from '@plunk/ui/theme';
import {useLayoutEffect} from 'react';

/** Keeps an open page in step with the device and with a choice made on our other sites. */
export function ThemeWatcher() {
  // Before paint, so a rebuilt document doesn't show a light frame first
  useLayoutEffect(watchTheme, []);
  return null;
}
