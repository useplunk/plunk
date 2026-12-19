import Image from 'next/image';

import logo from '@/public/assets/logo.svg';

/** The Plunk mark on the white app-icon tile the dashboard and auth pages use. */
export function Logo({className}: {className?: string}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-lg border border-hairline bg-white shadow-fragment dark:bg-tile ${className ?? ''}`}
    >
      <Image src={logo} alt="" className="size-[62%] dark:invert" priority />
    </span>
  );
}
