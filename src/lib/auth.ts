import type { AuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import Axios from "axios";
import { buildSignedProxyClientHeaders } from "./signed-proxy-headers";

/**
 * Direct axios instance for server-side token refresh ONLY.
 * Does NOT call getSession() — avoids the deadlock where the JWT callback
 * triggers getSession() → /api/auth/session → JWT callback → infinite loop.
 */
const backendBaseUrl = process.env.BACKEND_URL || process.env.NEXT_PUBLIC_BACKEND_URL;

const refreshAxios = Axios.create({
  baseURL: backendBaseUrl,
});

// Deduplicate concurrent server-side token refresh calls for the same refresh token
const pendingRefreshes = new Map<string, Promise<any>>();

async function refreshBackendSession(rtc: string, at: string) {
  const existing = pendingRefreshes.get(rtc);
  if (existing) {
    return existing;
  }

  const promise = refreshAxios
    .post(
      "/api/v1/iam/auth/refresh",
      { rtc },
      { headers: { Authorization: `Bearer ${at}` } },
    )
    .then(({ data }) => data)
    .finally(() => {
      pendingRefreshes.delete(rtc);
    });

  pendingRefreshes.set(rtc, promise);
  return promise;
}

const getApiErrorMessage = (error: any) => {
  return (
    error?.response?.data?.message ||
    error?.response?.data?.error ||
    error?.message ||
    "Unable to sign in right now."
  );
};

const getNextAuthSecret = () => {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("NEXTAUTH_SECRET environment variable must be set in production");
  }
  return secret || "dev-only-insecure-secret-do-not-use-in-prod";
};

export const authOptions: AuthOptions = {
  providers: [
    CredentialsProvider({
      id: "credentials",
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "text" },
        password: { label: "Password", type: "password" },
        lat: { label: "Latitude", type: "text" },
        lng: { label: "Longitude", type: "text" },
      },
      async authorize(credentials, req) {
        if (typeof credentials === "undefined") {
          return null;
        }

        try {
          if (!backendBaseUrl) {
            throw new Error('Backend URL is not configured');
          }

          const proxyHeaders = buildSignedProxyClientHeaders(req?.headers as any);
          const geoHeaders: Record<string, string> = {};
          const parsedLat = Number((credentials as any)?.lat);
          const parsedLng = Number((credentials as any)?.lng);
          if (
            (credentials as any)?.lat !== undefined &&
            (credentials as any)?.lat !== "" &&
            (credentials as any)?.lng !== undefined &&
            (credentials as any)?.lng !== "" &&
            Number.isFinite(parsedLat) &&
            Number.isFinite(parsedLng)
          ) {
            geoHeaders["x-client-lat"] = String(parsedLat);
            geoHeaders["x-client-lng"] = String(parsedLng);
          }

          const mergedHeaders = { ...proxyHeaders, ...geoHeaders };

          // Do not use the generated API client here: it calls getSession(),
          // which recursively invokes NextAuth while this credentials session
          // is still being established.
          const { data: res } = await refreshAxios.post(
            '/api/v1/iam/auth/signin',
            {
              emailOrUsername: credentials.email,
              password: credentials.password,
            },
            Object.keys(mergedHeaders).length > 0 ? { headers: mergedHeaders } : undefined,
          );

          if (typeof res !== "undefined") {
            return res as any;
          }

          return null;
        } catch (error: any) {
          throw new Error(getApiErrorMessage(error));
        }
      },
    }),
  ],

  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60,
  },

  cookies: {
    sessionToken: {
      name: process.env.NODE_ENV === "production"
        ? "__Secure-next-auth.session-token"
        : "next-auth.session-token",
      options: {
        httpOnly: true,
        sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
        domain: process.env.COOKIE_DOMAIN || (process.env.NODE_ENV === "production" ? ".nobstacle.com" : undefined),
      },
    },
    callbackUrl: {
      name: process.env.NODE_ENV === "production"
        ? "__Secure-next-auth.callback-url"
        : "next-auth.callback-url",
      options: {
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
    csrfToken: {
      name: process.env.NODE_ENV === "production"
        ? "__Host-next-auth.csrf-token"
        : "next-auth.csrf-token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
  },

  callbacks: {
    async jwt({ token, user, trigger }: any) {
      if (trigger === "update") {
        if (token?.user?.isGuest) {
          return token;
        }

        try {
          const data = await refreshBackendSession(
            token.user.backendTokens.rtc,
            token.user.backendTokens.at,
          );
          return { ...token, user: data };
        } catch (error) {
          console.error("Token refresh failed:", error);
          return null as any;
        }
      }

      if (user) {
        return { ...token, user };
      }

      if (!token || !token.user || !token.user.backendTokens) {
        return null as any;
      }

      if (token.user.isGuest) {
        const now = Date.now();
        const expiresIn = token.user.backendTokens.expiresIn;

        if (now >= expiresIn) {
          console.log("[PairingSession] Guest token expired, forcing logout");
          return null as any;
        }

        return token;
      }

      const now = new Date().getTime();
      const expiresIn = token.user.backendTokens.expiresIn;
      const remainingMs = expiresIn - now;

      if (now >= expiresIn) {
        console.log("[JWT] Token expired, attempting refresh...");
        const t0 = Date.now();

        try {
          const data = await refreshBackendSession(
            token.user.backendTokens.rtc,
            token.user.backendTokens.at,
          );
          console.log(`[JWT] Token refresh succeeded in ${Date.now() - t0}ms`);
          return { ...token, user: data };
        } catch (error) {
          console.error(`[JWT] Token refresh FAILED after ${Date.now() - t0}ms:`, error);
          return null as any;
        }
      }

      // Uncomment to verify tokens are NOT expiring on every nav:
      // console.log(`[JWT] Token valid, ${Math.round(remainingMs / 60000)}min remaining`);
      return token;
    },

    async session({ token, session }) {
      if (!token || !token.user) {
        return { ...session, user: null as any };
      }

      // Keep refresh token (rtc) strictly server-side inside the encrypted NextAuth JWT
      const { rtc: _rtc, rt: _rt, ...safeBackendTokens } =
        ((token.user.backendTokens || {}) as Record<string, any>);
      session.user = {
        ...token.user,
        backendTokens: safeBackendTokens as any,
      };

      return session;
    },

    async redirect({ url, baseUrl }) {
      // Strictly prevent open redirects (block protocol-relative //evil.com and external hosts)
      if (/^\/(?!\/)[^\\]*$/.test(url)) {
        return `${baseUrl}${url}`;
      }
      try {
        const parsed = new URL(url);
        if (parsed.origin === new URL(baseUrl).origin) {
          return parsed.toString();
        }
      } catch {
        // invalid URL falls back to baseUrl
      }
      return baseUrl;
    },
  },

  secret: getNextAuthSecret(),

  pages: {
    signIn: "/login",
    error: "/",
  },

  events: {
    async signOut(message: any) {
      console.log("User signed out:", {
        userId: message?.token?.user?.id ?? null,
        timestamp: new Date().toISOString(),
      });
    },
  },
};
