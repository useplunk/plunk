import '../styles/globals.css';
import {MotionConfig} from 'framer-motion';
import type {AppProps} from 'next/app';
import {Inter} from 'next/font/google';
import {useRouter} from 'next/router';
import React, {useEffect} from 'react';
import {Toaster} from 'sonner';
import {SWRConfig} from 'swr';
import {generateDefaultSeo} from 'next-seo/pages';
import Head from 'next/head';
import {NuqsAdapter} from 'nuqs/adapters/next/pages';
import {TooltipProvider, watchTheme} from '@plunk/ui';
import {ActiveProjectProvider, useActiveProject} from '../lib/contexts/ActiveProjectProvider';
import {AppLoader} from '../components/AppLoader';
import {CommandPaletteProvider} from '../components/CommandPalette';
import {StepUpProvider} from '../components/StepUp';
import {useProjects} from '../lib/hooks/useProject';
import {useTrackRecentPages} from '../lib/hooks/useTrackRecentPages';
import {useUser} from '../lib/hooks/useUser';
import {network} from '../lib/network';
import {pendingConnection, rememberConnection} from '../lib/pendingConnection';
import Script from 'next/script';

// Self-hosted at build time by next/font, so visitors' browsers never contact Google.
// Exposed as --font-inter on :root rather than a class, so portals (dialogs, toasts)
// rendered outside the app tree get it too.
const inter = Inter({subsets: ['latin'], display: 'swap'});

const PUBLIC_ROUTES = [
  '/auth/login',
  '/auth/signup',
  '/auth/reset-password',
  '/auth/verify-email',
  '/unsubscribe',
  '/subscribe',
  '/manage',
];

// Routes that don't require a project. /account has to be here: deleting your account is
// only allowed once you have left every project, so the page must stay reachable at zero.
const NO_PROJECT_ROUTES = ['/projects/create', '/account', '/connect/[uid]'];

function App({Component, pageProps}: AppProps) {
  return (
    <>
      <style jsx global>{`
        :root {
          --font-inter: ${inter.style.fontFamily};
        }
      `}</style>
      <Component {...pageProps} />
    </>
  );
}

function useIsPublicRoute(): boolean {
  const {pathname} = useRouter();
  return PUBLIC_ROUTES.some(route => pathname === route || pathname.startsWith(`${route}/`));
}

function AuthGuard({children}: {children: React.ReactNode}) {
  const {data: user, isLoading} = useUser();
  const router = useRouter();
  const isPublicRoute = useIsPublicRoute();
  const isConnectRoute = router.pathname === '/connect/[uid]';

  useEffect(() => {
    if (!isLoading && !user && !isPublicRoute) {
      if (isConnectRoute && typeof router.query.uid === 'string') {
        rememberConnection(router.query.uid);
      }
      void router.push('/auth/login');
    }

    if (!isLoading && user && (router.pathname === '/auth/login' || router.pathname === '/auth/signup')) {
      void router.push('/');
    }

    // Back to the app they were connecting before they had to log in
    const connection = pendingConnection();
    if (user && connection && !isPublicRoute && !isConnectRoute) {
      void router.replace(`/connect/${connection}`);
    }
  }, [user, isLoading, router, isPublicRoute, isConnectRoute]);

  if (isLoading && !isPublicRoute) {
    return <AppLoader message="Authenticating…" />;
  }

  // Don't render protected content if redirecting
  if (!user && !isPublicRoute) {
    return null;
  }

  return <>{children}</>;
}

function ProjectGuard({children}: {children: React.ReactNode}) {
  const {data: projects, isLoading} = useProjects();
  const router = useRouter();
  const isNoProjectRoute = NO_PROJECT_ROUTES.includes(router.pathname);

  useEffect(() => {
    if (!isLoading && projects && projects.length === 0 && !isNoProjectRoute) {
      void router.push('/projects/create');
    }
  }, [projects, isLoading, router, isNoProjectRoute]);

  if (isLoading && !isNoProjectRoute) {
    return <AppLoader message="Loading project…" />;
  }

  // Don't render protected content if redirecting
  if (!isLoading && projects && projects.length === 0 && !isNoProjectRoute) {
    return null;
  }

  return <>{children}</>;
}

export default function WithProviders(props: AppProps) {
  return (
    <NuqsAdapter>
      <SWRConfig
        value={{
          fetcher: (url: string) => network.fetch('GET', url),
          shouldRetryOnError: false,
        }}
      >
        <Head>
          {generateDefaultSeo({titleTemplate: '%s | Plunk', defaultTitle: 'Plunk | Email Platform Dashboard'})}
        </Head>

        <Script
          defer
          src="https://analytics.driaug.com/script.js"
          data-website-id="5880df93-9025-41ae-8e33-7c3da865f764"
          data-domains="next-app.useplunk.com"
        />

        {/* "user": framer-motion drops transform animations (keeps opacity) when the OS asks for reduced motion. */}
        <MotionConfig reducedMotion="user">
          <ActiveProjectProvider>
            <TooltipProvider delayDuration={100}>
              <StepUpProvider>
                <Root {...props} />
              </StepUpProvider>
            </TooltipProvider>
          </ActiveProjectProvider>
        </MotionConfig>
      </SWRConfig>
    </NuqsAdapter>
  );
}

function Root(props: AppProps) {
  const isPublicRoute = useIsPublicRoute();
  const {activeProject} = useActiveProject();

  useTrackRecentPages();
  useEffect(watchTheme, []);

  return (
    <>
      <Toaster position={'top-right'} />

      <div>
        <AuthGuard>
          {isPublicRoute ? (
            <App {...props} />
          ) : (
            <ProjectGuard>
              <CommandPaletteProvider>
                {/* Pages hold state of the project they opened with: selections, drafts, filters. */}
                <App key={activeProject?.id} {...props} />
              </CommandPaletteProvider>
            </ProjectGuard>
          )}
        </AuthGuard>
      </div>
    </>
  );
}
