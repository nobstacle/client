import crypto from "crypto";

/**
 * Builds HMAC-signed client IP & country forwarding headers for Next.js server-to-server
 * calls to the NestJS backend (e.g. NextAuth signin and /api/pairing/login).
 * Only emits headers when `INTERNAL_PROXY_SECRET` is configured.
 */
export function buildSignedProxyClientHeaders(
  headersLike?: Headers | Record<string, string | string[] | undefined> | null,
): Record<string, string> {
  const secret = (process.env.INTERNAL_PROXY_SECRET || "").trim();
  if (!secret || !headersLike) return {};

  const getHeader = (name: string): string => {
    if (typeof (headersLike as Headers).get === "function") {
      return ((headersLike as Headers).get(name) || "").trim();
    }
    const rec = headersLike as Record<string, string | string[] | undefined>;
    const val = rec[name] ?? rec[name.toLowerCase()];
    if (Array.isArray(val)) return String(val[0] || "").trim();
    return typeof val === "string" ? val.trim() : "";
  };

  const rawIp =
    getHeader("cf-connecting-ip") ||
    getHeader("x-vercel-forwarded-for").split(",")[0].trim() ||
    getHeader("x-forwarded-for").split(",")[0].trim() ||
    getHeader("x-real-ip");

  if (!rawIp) return {};

  const country = (
    getHeader("cf-ipcountry") ||
    getHeader("x-vercel-ip-country") ||
    getHeader("x-country-code")
  )
    .trim()
    .toUpperCase();

  const ts = String(Date.now());
  const payload = `${rawIp}|${country}|${ts}`;
  const sig = crypto.createHmac("sha256", secret).update(payload).digest("hex");

  return {
    "x-nobstacle-client-ip": rawIp,
    ...(country ? { "x-nobstacle-client-country": country } : {}),
    "x-nobstacle-proxy-ts": ts,
    "x-nobstacle-proxy-sig": sig,
  };
}
