import {Button, cn} from '@plunk/ui';
import React, {useSyncExternalStore} from 'react';

import {API_URI} from '../../lib/constants';

export type AuthMethod = 'email' | 'google' | 'github' | 'authentik';

const STORAGE_KEY = 'plunk_last_auth_method';

export function rememberAuthMethod(method: AuthMethod) {
  localStorage.setItem(STORAGE_KEY, method);
}

function readAuthMethod(): AuthMethod | null {
  const stored = localStorage.getItem(STORAGE_KEY);
  return stored === 'email' || stored === 'google' || stored === 'github' || stored === 'authentik' ? stored : null;
}

const noSubscription = () => () => {};

/**
 * How this browser last signed in. The server snapshot is null because the server render has no
 * localStorage; React then swaps in the stored value after hydration without a mismatch.
 */
export function useLastAuthMethod() {
  return useSyncExternalStore(noSubscription, readAuthMethod, () => null);
}

export function LastUsedBadge({className}: {className?: string}) {
  return (
    <span
      className={cn(
        'inline-flex h-5 items-center gap-1.5 rounded-full bg-white px-2 text-[11px] leading-none font-medium whitespace-nowrap text-neutral-700 shadow-[inset_0_0_0_1px_#e5e5e5,0_1px_2px_rgba(0,0,0,0.04)]',
        className,
      )}
    >
      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-green-500 ring-2 ring-green-500/20" />
      Last used
    </span>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" />
    </svg>
  );
}

function AuthentikIcon() {
  return (
    <svg viewBox="0 -117.56 998.94 998.94" fill="#FD4B2D" aria-hidden>
      <path d="M829.67,0h-425.28c-93.1,0-169.27,76.17-169.27,169.27v425.28c0,93.1,76.17,169.27,169.27,169.27h50.18v-165.68h324.96v165.68h50.14c93.1,0,169.27-76.17,169.27-169.27V169.27C998.94,76.17,922.77,0,829.67,0ZM755.98,463.53H235.4v-114.49h268.96v-158.97h43.68v94.7h25.61v-94.7h30.88v69.64h25.61v-69.64h30.88v116.35h25.61v-116.35h43.68v158.97h25.69v114.49Z" />
      <path d="M237.36,342.19h-.02c-25.34-34.27-63.32-69.15-105.42-69.15-48.4.03-92.89,26.58-115.91,69.15-48.08,83.85,18.39,196.94,115.91,194.36,75.46,0,137.69-111.95,137.69-131.75,0-8.76-12.18-35.49-32.25-62.61ZM77.32,342.19c27.16-23.43,66.59-30.27,95.1,0h.02c21.51,19.51,40.28,47.91,47.08,62.35-84.6,176.88-232.87,26.13-142.2-62.35Z" />
    </svg>
  );
}

const PROVIDERS = [
  {id: 'google', label: 'Google', Icon: GoogleIcon},
  {id: 'github', label: 'GitHub', Icon: GitHubIcon},
  {id: 'authentik', label: 'Authentik', Icon: AuthentikIcon},
] as const;

/**
 * Google, GitHub and Authentik sign-in, side by side, followed by the "or" divider before the email form.
 * Renders nothing when no provider is configured.
 */
export function OAuthButtons({
  google,
  github,
  authentik = false,
  lastUsed,
}: {
  google: boolean;
  github: boolean;
  authentik?: boolean;
  lastUsed?: AuthMethod | null;
}) {
  const configured = {google, github, authentik};
  const enabled = PROVIDERS.filter(provider => configured[provider.id]);
  if (enabled.length === 0) return null;

  return (
    <>
      <div className={cn('grid gap-2', enabled.length === 2 && 'grid-cols-2', enabled.length === 3 && 'grid-cols-3')}>
        {enabled.map(({id, label, Icon}) => (
          <Button
            key={id}
            type="button"
            variant="outline"
            className="relative h-10 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
            onClick={() => {
              rememberAuthMethod(id);
              window.location.href = `${API_URI}/oauth/${id}/outbound`;
            }}
          >
            <Icon />
            {label}
            {lastUsed === id && <LastUsedBadge className="absolute -top-2.5 right-2" />}
          </Button>
        ))}
      </div>

      <div className="my-6 flex items-center gap-3 text-xs text-neutral-400">
        <span className="h-px flex-1 bg-neutral-200" />
        or
        <span className="h-px flex-1 bg-neutral-200" />
      </div>
    </>
  );
}
