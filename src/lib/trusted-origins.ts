const CHROME_EXTENSION_ORIGIN_RE = /^chrome-extension:\/\/[a-p]{32}$/;

function parseConfiguredExtensionIds(): string[] {
  const raw =
    process.env.CHROME_EXTENSION_ID ||
    process.env.NEXT_PUBLIC_CHROME_EXTENSION_ID ||
    "";
  return raw
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter((id) => /^[a-p]{32}$/.test(id));
}

function parseExtraTrustedOrigins(): string[] {
  const raw =
    process.env.ALLOWED_EXTENSION_ORIGINS ||
    process.env.NEXT_PUBLIC_ALLOWED_EXTENSION_ORIGINS ||
    "";
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Validates whether an HTTP `Origin` or `MessageEvent.origin` belongs to Nobstacle
 * or its Chrome extension. When `CHROME_EXTENSION_ID` / `NEXT_PUBLIC_CHROME_EXTENSION_ID`
 * is set, extension trust is strictly pinned to those exact 32-character extension IDs.
 */
export function isTrustedNobstacleOrigin(
  origin: string | null | undefined,
  currentOrigin?: string,
): boolean {
  if (!origin || typeof origin !== "string") return false;
  const trimmed = origin.trim();
  if (!trimmed) return false;

  if (currentOrigin && trimmed === currentOrigin) return true;
  if (trimmed === "https://nobstacle.com" || trimmed === "https://www.nobstacle.com") {
    return true;
  }

  const extra = parseExtraTrustedOrigins();
  if (extra.includes(trimmed)) return true;

  if (trimmed.startsWith("chrome-extension://")) {
    const pinnedIds = parseConfiguredExtensionIds();
    if (pinnedIds.length > 0) {
      return pinnedIds.some((id) => trimmed === `chrome-extension://${id}`);
    }
    return CHROME_EXTENSION_ORIGIN_RE.test(trimmed);
  }

  if (
    process.env.NODE_ENV !== "production" &&
    (trimmed.startsWith("http://localhost:") ||
      trimmed === "http://localhost" ||
      trimmed.startsWith("http://127.0.0.1:") ||
      trimmed === "http://127.0.0.1")
  ) {
    return true;
  }

  return false;
}

/**
 * Returns the CSP `frame-ancestors` token(s) for Chrome extensions.
 * Pins exact `chrome-extension://<id>` entries when `CHROME_EXTENSION_ID` is configured.
 */
export function getAllowedExtensionFrameAncestors(): string {
  const pinnedIds = parseConfiguredExtensionIds();
  if (pinnedIds.length > 0) {
    return pinnedIds.map((id) => `chrome-extension://${id}`).join(" ");
  }
  return "chrome-extension://*";
}

/**
 * Strictly validates that an origin belongs to Meta / Facebook over HTTPS
 * (prevents substring bypasses like `https://facebook.com.attacker.tld`).
 */
export function isTrustedMetaOrigin(origin: string | null | undefined): boolean {
  if (!origin || typeof origin !== "string") return false;
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === "facebook.com" ||
      host.endsWith(".facebook.com") ||
      host === "fb.com" ||
      host.endsWith(".fb.com")
    );
  } catch {
    return false;
  }
}

/**
 * Validates URLs used in `<a href>` / Markdown links.
 * Blocks `javascript:`, `vbscript:`, `data:`, and protocol-relative `//evil.com`.
 */
export function isSafeHrefUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== "string") return false;
  const normalized = url.replace(/[\u0000-\u0020]+/g, "").toLowerCase();
  if (!normalized) return false;
  if (normalized.startsWith("//")) return false;
  return (
    normalized.startsWith("https://") ||
    normalized.startsWith("http://") ||
    normalized.startsWith("mailto:") ||
    normalized.startsWith("tel:") ||
    normalized.startsWith("/") ||
    normalized.startsWith("#")
  );
}

/**
 * Validates URLs used in `<img src>` within user/CMS Markdown content.
 */
export function isSafeImageUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== "string") return false;
  const normalized = url.replace(/[\u0000-\u0020]+/g, "").toLowerCase();
  if (!normalized || normalized.startsWith("//")) return false;
  return (
    normalized.startsWith("https://") ||
    normalized.startsWith("http://") ||
    normalized.startsWith("/")
  );
}

/**
 * Validates URLs bound to `<iframe src>` (HTTPS required in production).
 */
export function isSafeIframeUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== "string") return false;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol === "https:") return true;
    if (
      process.env.NODE_ENV !== "production" &&
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Safely serializes JSON-LD for `<script type="application/ld+json">` so `<`
 * characters cannot break out of the script tag (`</script>`).
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
