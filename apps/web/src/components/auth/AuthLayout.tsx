import {PASSWORD_MIN_LENGTH} from '@plunk/shared';
import {Button, cn, IconSpinner, ThemeSwitch} from '@plunk/ui';
import Image from 'next/image';
import React from 'react';

import {invalidFieldClass} from '../FieldMessage';

// The dot grid fades out behind the form: texture at the edges, a calm field where people type.
const DOT_GRID: React.CSSProperties = {
  backgroundImage: 'radial-gradient(var(--dot-grid-strong) 1px, transparent 1px)',
  backgroundSize: '20px 20px',
  maskImage: 'radial-gradient(circle at 50% 44%, transparent 300px, #000 620px)',
  WebkitMaskImage: 'radial-gradient(circle at 50% 44%, transparent 300px, #000 620px)',
};

/**
 * The page shell for signing in and account setup: one centred column under the Plunk mark,
 * no card, and an optional footer pinned to the bottom of the page (legal text).
 */
export function AuthLayout({
  title,
  description,
  children,
  footer,
  tall = false,
}: {
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Starts higher on the page, for a form that would otherwise push its buttons off a laptop screen. */
  tall?: boolean;
}) {
  return (
    <div className="relative flex min-h-screen flex-col bg-neutral-50">
      <div aria-hidden className="pointer-events-none fixed inset-0" style={DOT_GRID} />

      <ThemeSwitch className="absolute top-5 right-5 z-10 bg-white" />

      <main className="relative flex flex-1 justify-center px-6">
        <div
          className={cn(
            'w-full max-w-[360px] pb-16',
            tall ? 'pt-[max(3rem,7vh)]' : 'pt-[max(3rem,12vh)] sm:pt-[max(4rem,24vh)]',
          )}
        >
          <div className="mx-auto mb-6 flex h-11 w-11 items-center justify-center rounded-xl border border-neutral-200 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.05),0_4px_12px_-4px_rgba(0,0,0,0.06)]">
            <Image src="/assets/logo.svg" alt="" aria-hidden width={22} height={22} className="dark:invert" priority />
          </div>
          <h1 className="text-center text-2xl font-semibold tracking-[-0.02em] text-balance text-neutral-900">
            {title}
          </h1>
          {description && <p className="mt-2 text-center text-sm text-balance text-neutral-500">{description}</p>}
          <div className="mt-8">{children}</div>
        </div>
      </main>

      {footer && <footer className="relative flex justify-center px-6 pb-8">{footer}</footer>}
    </div>
  );
}

/** Inputs on the auth pages sit on the off-white page, so they need their own white fill. */
export const authInputClassName = cn('h-10 bg-white', invalidFieldClass);

// Text links in the auth and account flows, with the kit's focus ring so they look focused the
// same way as the fields and buttons around them. The padding gives the ring room around the text;
// the matching negative margin keeps the text where it was.
/** A secondary action, such as "Forgot password?" or "Back". */
export const quietLinkClassName =
  'text-neutral-500 transition-colors hover:text-neutral-900 -mx-1 rounded-md px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
/** The link to the other auth page, such as "Sign up" under the login form. */
export const switchLinkClassName =
  'font-medium text-neutral-900 underline decoration-neutral-300 underline-offset-4 transition-colors hover:decoration-neutral-900 -mx-1 rounded-md px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

export const PASSWORD_HINT = `At least ${PASSWORD_MIN_LENGTH} characters.`;

/** The full-width button under an auth form. */
export function AuthSubmit({
  busy,
  busyText,
  disabled = false,
  ref,
  children,
}: {
  busy: boolean;
  busyText: string;
  disabled?: boolean;
  ref?: React.Ref<HTMLButtonElement>;
  children: React.ReactNode;
}) {
  return (
    <Button ref={ref} type="submit" className="mt-3 h-10 w-full" disabled={busy || disabled}>
      {busy && <IconSpinner size="sm" />}
      {busy ? busyText : children}
    </Button>
  );
}

export function AuthFieldRow({label, accessory}: {label: React.ReactNode; accessory?: React.ReactNode}) {
  return (
    <div className="flex h-5 items-center justify-between gap-3">
      {label}
      {accessory}
    </div>
  );
}
