'use client';

import { useCallback, useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import {
  BUILD_VERSION_KEY,
  purgeClientStateForDeploy,
} from '../utils/deployClientPurge';
import { isMicrophoneCaptureActive } from '../utils/microphoneManager';

const VERSION_POLL_MS = 30_000;
const ROUTE_CHECK_DEBOUNCE_MS = 2_000;

const shouldSignOutOnDeploy = () =>
  process.env.NEXT_PUBLIC_DEPLOY_SIGN_OUT === 'true';

export function VersionChecker() {
  const pathname = usePathname();
  const isRefreshingRef = useRef(false);
  const checkInFlightRef = useRef<Promise<void> | null>(null);
  const lastCheckedAtRef = useRef(0);
  const routeDebounceRef = useRef<number | null>(null);

  const checkVersion = useCallback(async (updateRegistration = false) => {
    if (isRefreshingRef.current) return;
    // Never reload/purge while the microphone is requesting permission or recording
    // (on kiosk/Neorcha iPads, permission sheets trigger blur -> focus events).
    if (isMicrophoneCaptureActive()) return;
    if (checkInFlightRef.current) return checkInFlightRef.current;

    const run = (async () => {
      try {
        if (updateRegistration && 'serviceWorker' in navigator) {
          const registration = await navigator.serviceWorker.getRegistration();
          await registration?.update();
        }

        const res = await fetch(`/version.json?t=${Date.now()}`, {
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache' },
        });
        if (!res.ok) return;

        const data = await res.json();
        const serverBuildId = String(data.buildId ?? '');
        if (!serverBuildId) return;

        const localBuildId = localStorage.getItem(BUILD_VERSION_KEY);

        if (!localBuildId) {
          localStorage.setItem(BUILD_VERSION_KEY, serverBuildId);
          return;
        }

        if (localBuildId !== serverBuildId) {
          // Re-check right before purging so an active mic session is never killed
          if (isMicrophoneCaptureActive()) return;
          isRefreshingRef.current = true;
          console.info(
            `[VersionChecker] New deployment ${serverBuildId} (was ${localBuildId}) — purging client storage and caches`,
          );
          await purgeClientStateForDeploy({
            newBuildId: serverBuildId,
            signOut: shouldSignOutOnDeploy(),
          });
        }
      } catch (err) {
        console.warn('Version check error:', err);
      } finally {
        lastCheckedAtRef.current = Date.now();
        checkInFlightRef.current = null;
      }
    })();

    checkInFlightRef.current = run;
    return run;
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV === 'development') {
      return;
    }

    const url = new URL(window.location.href);
    if (url.searchParams.has('__deploy')) {
      url.searchParams.delete('__deploy');
      window.history.replaceState({}, '', url.toString());
    }
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV === 'development') {
      return;
    }

    checkVersion(true);

    const isClientDisplay =
      pathname === '/client' || pathname?.startsWith('/client/');

    const interval = window.setInterval(() => checkVersion(true), VERSION_POLL_MS);
    const onFocus = () => {
      // On /client kiosks (e.g. Neorcha), native permission dialogs cause blur -> focus;
      // avoid immediate reload checks on focus bounce (the 30s interval handles updates safely).
      if (isClientDisplay || isMicrophoneCaptureActive()) return;
      checkVersion(true);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        if (isClientDisplay || isMicrophoneCaptureActive()) return;
        checkVersion(true);
      }
    };

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [checkVersion, pathname]);

  useEffect(() => {
    if (process.env.NODE_ENV === 'development') return;

    if (routeDebounceRef.current) {
      window.clearTimeout(routeDebounceRef.current);
    }

    routeDebounceRef.current = window.setTimeout(() => {
      const elapsed = Date.now() - lastCheckedAtRef.current;
      if (elapsed < VERSION_POLL_MS) {
        return;
      }
      checkVersion(false);
    }, ROUTE_CHECK_DEBOUNCE_MS);

    return () => {
      if (routeDebounceRef.current) {
        window.clearTimeout(routeDebounceRef.current);
      }
    };
  }, [pathname, checkVersion]);

  return null;
}
