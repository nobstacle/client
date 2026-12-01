'use client';

import { useEffect, useState, useRef } from 'react';
import ClientHeader from "../dashboard/ClientHeader";
import { SocketContextProvider } from '@/context/SocketContextProvider';
import { CompanyContextProvider } from '@/context/CompanyProvider';

export default function HeaderOnlyPage() {
  const [mounted, setMounted] = useState(false);
  const [isInIframe, setIsInIframe] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const authTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const authCheckAttempts = useRef(0);

  useEffect(() => {
    setMounted(true);
    setIsInIframe(window.self !== window.top);
  }, []);

  // Track verified parent origin so we never leak session info to wildcard '*'
  const verifiedParentOriginRef = useRef<string | null>(null);

  const isTrustedParentOrigin = (origin: string): boolean => {
    if (!origin) return false;
    if (origin === window.location.origin) return true;
    if (origin === 'https://nobstacle.com' || origin === 'https://www.nobstacle.com') return true;
    if (origin.startsWith('chrome-extension://')) return true;
    if (
      process.env.NODE_ENV !== 'production' &&
      (origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:'))
    ) {
      return true;
    }
    return false;
  };

  // Function to check session
  const checkSession = async () => {
    try {
      const response = await fetch('/api/auth/session', {
        credentials: 'include',
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache',
          'Pragma': 'no-cache'
        }
      });

      if (response.ok) {
        const sessionData = await response.json();

        if (sessionData?.user) {
          setUser(sessionData.user);
          setLoading(false);

          if (authTimeoutRef.current) {
            clearTimeout(authTimeoutRef.current);
            authTimeoutRef.current = null;
          }

          // NEVER transmit backendTokens (at/rtc) via postMessage; send minimal UI profile only
          const safeUserProfile = {
            id: sessionData.user.id,
            email: sessionData.user.email,
            firstName: sessionData.user.firstName,
            lastName: sessionData.user.lastName,
            companyId: sessionData.user.companyId,
            Roles: sessionData.user.Roles,
          };
          const targetOrigin = verifiedParentOriginRef.current;
          if (targetOrigin && isTrustedParentOrigin(targetOrigin)) {
            window.parent.postMessage(
              {
                type: 'AUTH_STATUS_UPDATE',
                isAuthenticated: true,
                user: safeUserProfile,
              },
              targetOrigin,
            );
          }

          return true;
        } else {
          setLoading(false);
        }
      } else {
        setLoading(false);
      }
    } catch (err) {
      console.error('[HeaderOnly] Error checking session:', err);
      setLoading(false);
    }

    return false;
  };

  useEffect(() => {
    if (!isInIframe) {
      setLoading(false);
      return;
    }

    let authReceived = false;

    const handler = async (event: MessageEvent) => {
      if (event.origin && isTrustedParentOrigin(event.origin)) {
        verifiedParentOriginRef.current = event.origin;
      }

      if (event.data?.type === 'EXTENSION_AUTH') {
        if (!isTrustedParentOrigin(event.origin)) return;
        if (authReceived) return; // Prevent duplicate processing
        authReceived = true;

        if (authTimeoutRef.current) {
          clearTimeout(authTimeoutRef.current);
          authTimeoutRef.current = null;
        }

        // Wait a bit for cookies to be fully available
        await new Promise(resolve => setTimeout(resolve, 800));

        // Now check session
        const success = await checkSession();

        if (!success) {
          await new Promise(resolve => setTimeout(resolve, 1200));
          await checkSession();
        }
      }

      if (event.data?.type === 'REFRESH_AUTH') {
        if (!isTrustedParentOrigin(event.origin)) return;
        await new Promise(resolve => setTimeout(resolve, 500));
        await checkSession();
      }
    };

    window.addEventListener('message', handler);

    // Request auth from parent using non-sensitive ping (never sends user/token data)
    const requestAuth = () => {
      const target = verifiedParentOriginRef.current || window.location.origin;
      try {
        window.parent.postMessage({ type: 'REQUEST_AUTH' }, target);
      } catch {
        // Ignore cross-origin mismatch until extension responds
      }
    };

    // Request auth once on mount
    requestAuth();

    // Throttled fallbacks to avoid flooding messages/chrome storage calls
    const retry1 = setTimeout(() => {
      if (!authReceived && !user) requestAuth();
    }, 500);

    const retry2 = setTimeout(() => {
      if (!authReceived && !user) requestAuth();
    }, 1500);

    authTimeoutRef.current = setTimeout(async () => {
      if (!authReceived && !user) {
        console.log('[HeaderOnly] ⏱️ Auth timeout - checking session with retries');

        // Try multiple times with shorter delays
        for (let i = 0; i < 7; i++) {
          if (authReceived || user) break;

          const success = await checkSession();
          if (success) {
            console.log('[HeaderOnly] ✅ Session found on retry', i + 1);
            break;
          }
          if (i < 6) {
            await new Promise(resolve => setTimeout(resolve, 800));
          }
        }
      }
    }, 10000);

    return () => {
      window.removeEventListener('message', handler);
      clearTimeout(retry1);
      clearTimeout(retry2);
      if (authTimeoutRef.current) {
        clearTimeout(authTimeoutRef.current);
      }
    };
  }, [isInIframe]);

  useEffect(() => {
    if (!isInIframe) return;

    const interval = setInterval(() => {
      console.log('[HeaderOnly] 🔄 Periodic session check');
      checkSession();
    }, 30000); // Every 30 seconds

    return () => clearInterval(interval);
  }, [isInIframe]);

  if (!mounted) {
    return null;
  }

  if (loading) {
    return (
      <div style={{
        height: '56px',
        background: 'transparent',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
      }}>
        <div style={{
          color: '#ffffff',
          fontSize: '14px',
          opacity: 0.8,
          textShadow: '0 1px 2px rgba(0,0,0,0.35)'
        }}>
          Loading...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div style={{
        height: '56px',
        padding: '0 24px',
        background: 'transparent',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        boxShadow: 'none'
      }}>
        <div style={{
          fontWeight: '500',
          color: '#ffffff',
          fontSize: '14px'
        }}>
          Not logged in
        </div>
        <button
          onClick={() => window.open('https://nobstacle.com', '_blank')}
          style={{
            padding: '8px 16px',
            background: 'rgba(255, 255, 255, 0.9)',
            color: '#1f2937',
            border: 'none',
            borderRadius: '6px',
            cursor: 'pointer',
            fontWeight: '500',
            fontSize: '14px'
          }}
        >
          Login
        </button>
      </div>
    );
  }

  const mockSession = {
    user: {
      ...user,
      backendTokens: user.backendTokens
    },
    expires: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
  };

  return (
    <CompanyContextProvider>
      <SocketContextProvider>
        <ClientHeader user={mockSession} />
      </SocketContextProvider>
    </CompanyContextProvider>
  );
}
