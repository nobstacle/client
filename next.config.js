/** @type {import('next').NextConfig} */

const withPWA = require("@ducanh2912/next-pwa").default({
  dest: "public",
  // Never register a SW in local next dev — it fights HMR and serves stale chunks.
  disable: process.env.NODE_ENV === "development",
  // Aggressive HTML/nav caching is what left users on deleted _next/static hashes after deploy.
  cacheOnFrontEndNav: false,
  aggressiveFrontEndNavCaching: false,
  reloadOnOnline: true,
  dynamicStartUrl: false,
  extendDefaultRuntimeCaching: true,
  workboxOptions: {
    disableDevLogs: true,
    skipWaiting: true,
    clientsClaim: true,
    cleanupOutdatedCaches: true,
    runtimeCaching: [
      {
        urlPattern: ({ url, sameOrigin }) =>
          sameOrigin && (url.pathname === "/" || url.pathname === ""),
        handler: "NetworkFirst",
        options: {
          cacheName: "start-url",
          networkTimeoutSeconds: 3,
          expiration: {
            maxEntries: 1,
            maxAgeSeconds: 60 * 60 * 24,
          },
        },
      },
      {
        urlPattern: /^https?:\/\/.*\/(_next\/static\/).*/i,
        handler: "StaleWhileRevalidate",
        options: {
          cacheName: "next-static-assets",
          expiration: {
            maxEntries: 200,
            maxAgeSeconds: 60 * 60 * 24 * 7,
          },
        },
      },
      {
        // Never cache authenticated app/kiosk HTML pages in Workbox (protects shared reception desks)
        urlPattern: ({ url, sameOrigin }) =>
          sameOrigin &&
          (url.pathname.startsWith("/dashboard") ||
            url.pathname.startsWith("/client") ||
            url.pathname.startsWith("/header-only") ||
            url.pathname.startsWith("/onboard")),
        handler: "NetworkOnly",
      },
      {
        urlPattern: ({ request }) => request.mode === "navigate",
        handler: "NetworkFirst",
        options: {
          cacheName: "pages",
          networkTimeoutSeconds: 3,
          expiration: {
            maxEntries: 32,
            maxAgeSeconds: 60 * 60 * 24,
          },
        },
      },
      // Ads / analytics must never produce uncaught Workbox no-response errors when blocked by ad blockers.
      {
        urlPattern: /^https:\/\/(.*\.)?(google|googleadservices|googlesyndication|doubleclick|googletagmanager|google-analytics)\.(com|net)\/.*/i,
        handler: "NetworkOnly",
        options: {
          plugins: [
            {
              fetchDidFail: async () => {
                // Return empty 204 response when ad/tracking requests are blocked by client
                return new Response("", { status: 204, statusText: "No Content" });
              },
            },
          ],
        },
      },
      {
        urlPattern: /^https:\/\/.*\/api\/.*/i,
        handler: "NetworkOnly",
      },
    ],
  },
});

const isDev = process.env.NODE_ENV !== "production";
const devConnectOrigins = isDev
  ? " http://localhost:* http://127.0.0.1:* ws://localhost:* ws://127.0.0.1:*"
  : "";
const devFrameOrigins = isDev ? " http://localhost:* http://127.0.0.1:*" : "";

const baseCspDirectives = [
  "default-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://connect.facebook.net https://maps.googleapis.com https://www.googletagmanager.com https://www.google-analytics.com https://pagead2.googlesyndication.com https://www.googleadservices.com https://googleads.g.doubleclick.net https://assets.calendly.com https://unpkg.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://assets.calendly.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob: https:",
  "font-src 'self' data: https://fonts.gstatic.com https://maps.gstatic.com",
  "worker-src 'self' blob:",
  `frame-src 'self' https:${devFrameOrigins}`,
  `connect-src 'self' https: wss:${devConnectOrigins}`,
].join("; ");

const nextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      {
        // Enforced baseline security headers for all routes
        source: "/(.*)",
        headers: [
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains; preload",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
        ],
      },
      {
        // Enforced CSP + framing protection on standard routes (excluding embeddable /client, /header-only, /forms, /pair)
        source: "/((?!header-only|client|forms|pair).*)",
        headers: [
          {
            key: "Content-Security-Policy",
            value: `${baseCspDirectives}; frame-ancestors 'self'`,
          },
          {
            // Allows Meta FB.login popups while isolating cross-origin browsing contexts (excluded on /client so embedded host wrappers like Neorcha are never severed)
            key: "Cross-Origin-Opener-Policy",
            value: "same-origin-allow-popups",
          },
          {
            key: "Cross-Origin-Resource-Policy",
            value: "same-site",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(self), geolocation=(self)",
          },
          {
            key: "X-Frame-Options",
            value: "SAMEORIGIN",
          },
        ],
      },
      {
        // Enforced CSP without restrictive frame-ancestors on intentionally embeddable routes (/forms, /pair)
        source: "/forms/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: baseCspDirectives,
          },
        ],
      },
      {
        source: "/pair/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: baseCspDirectives,
          },
        ],
      },
      {
        // Allow microphone/camera on /client and /header-only when embedded inside Neorcha or desk wrappers
        source: "/client/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: baseCspDirectives,
          },
          {
            key: "Permissions-Policy",
            value: "camera=*, microphone=*, geolocation=*",
          },
        ],
      },
      {
        source: "/client",
        headers: [
          {
            key: "Content-Security-Policy",
            value: baseCspDirectives,
          },
          {
            key: "Permissions-Policy",
            value: "camera=*, microphone=*, geolocation=*",
          },
        ],
      },
      {
        source: "/header-only/:path*",
        headers: [
          {
            key: "Permissions-Policy",
            value: "camera=*, microphone=*, geolocation=*",
          },
        ],
      },
      {
        source: "/header-only",
        headers: [
          {
            key: "Permissions-Policy",
            value: "camera=*, microphone=*, geolocation=*",
          },
        ],
      },
      {
        // Prevent browsers from caching the service worker file.
        // A stale sw.js prevents users from receiving new deployments
        // without manually clearing cache or using Incognito mode.
        source: "/sw.js",
        headers: [
          {
            key: "Cache-Control",
            value: "no-store, no-cache, must-revalidate, proxy-revalidate",
          },
        ],
      },
      {
        // Workbox precache manifest must also never be cached at the HTTP layer
        // so that the updated SW picks up the new asset manifest immediately.
        source: "/workbox-:hash.js",
        headers: [
          {
            key: "Cache-Control",
            value: "no-store, no-cache, must-revalidate, proxy-revalidate",
          },
        ],
      },
      {
        // Version checking endpoint to detect new deployments
        source: "/version.json",
        headers: [
          {
            key: "Cache-Control",
            value: "no-store, no-cache, must-revalidate, proxy-revalidate",
          },
        ],
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "storage.googleapis.com",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  // Barrel-file libraries (antd, icon packs) pull in thousands of modules per
  // import. `optimizePackageImports` rewrites these to import only what is
  // actually used, which sharply reduces the amount of JS compiled per route
  // (faster dev compiles) and shipped to the browser (faster navigation).
  experimental: {
    optimizePackageImports: [
      "antd",
      "@ant-design/icons",
      "react-icons",
    ],
  },
  typescript: {
    ignoreBuildErrors: true,
  },
};

module.exports = withPWA(nextConfig);
