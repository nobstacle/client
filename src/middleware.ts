import { getToken } from "next-auth/jwt";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  getAllowedExtensionFrameAncestors,
  isTrustedNobstacleOrigin,
} from "./lib/trusted-origins";

export async function middleware(req: NextRequest) {
  const url = req.nextUrl.clone();
  const pathname = req.nextUrl.pathname;

  // ── MUST be first — before ANY other check including getToken() ────────────
  // These paths are fully public and must never require authentication.
  if (
    pathname.startsWith("/pair/") ||
    pathname === "/pair" ||
    pathname.startsWith("/forms/") ||
    pathname === "/forms" ||
    pathname.startsWith("/blog") ||
    pathname.startsWith("/api/pairing")   // catches /api/pairing/login and /api/pairing/login/
  ) {
    if (process.env.DEBUG_MIDDLEWARE) console.log("✅ PUBLIC / BLOG / PAIRING PATH — bypassing auth:", pathname);
    const response = NextResponse.next();
    response.headers.delete("X-Frame-Options");
    if (pathname.startsWith("/forms/") || pathname === "/forms") {
      response.headers.set("Referrer-Policy", "no-referrer");
    }
    return response;
  }

  // NextAuth internal routes — no role checks needed; skipping getToken() avoids
  // a JWT decode on every /api/auth/session poll (called by many parallel hooks).
  if (
    pathname === "/api/auth/session" ||
    pathname === "/api/auth/csrf" ||
    pathname === "/api/auth/signin" ||
    pathname === "/api/auth/signout" ||
    pathname === "/api/auth/clear-session" ||
    pathname === "/api/auth/providers" ||
    pathname.startsWith("/api/auth/callback/")
  ) {
    const response = NextResponse.next();
  if (
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/client") ||
    pathname.startsWith("/onboard")
  ) {
    response.headers.set("Cache-Control", "private, no-store");
  }
  return response;
  }

  // Exact case-sensitive redirect from legacy /Whatsapp to canonical /whatsapp
  if (pathname === "/Whatsapp") {
    url.pathname = "/whatsapp";
    return NextResponse.redirect(url, 308);
  }

  // Fully public pages that never use token data for redirects or role checks.
  const publicNoAuthPaths = new Set([
    "/privacy",
    "/terms",
    "/display",
    "/registeration",
    "/Upselling",
    "/Screens",
    "/whatsapp",
    "/home",
    "/login",
    "/blog",
  ]);
  if (publicNoAuthPaths.has(pathname) || pathname.startsWith("/blog/")) {
    const response = NextResponse.next();
  if (
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/client") ||
    pathname.startsWith("/onboard")
  ) {
    response.headers.set("Cache-Control", "private, no-store");
  }
  return response;
  }

  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("NEXTAUTH_SECRET must be configured in production");
  }

  const t0 = Date.now();
  const token = await getToken({
    req,
    secret: secret || "dev-only-insecure-secret-do-not-use-in-prod",
    cookieName:
      process.env.NODE_ENV === "production"
        ? "__Secure-next-auth.session-token"
        : "next-auth.session-token",
  });
  if (Date.now() - t0 > 500) {
    console.log(`[Middleware] getToken() took ${Date.now() - t0}ms for ${pathname}`);
  }

  const isAuthenticated = !!token;
  const isAdmin = token?.user?.Roles?.includes("Admin");
  const isStaff = token?.user?.Roles?.includes("Staff");
  const isUser = token?.user?.Roles?.includes("User");
  const isCompanyExist = !!token?.user?.companyId;
  const isSAdmin = token?.user?.Roles?.includes("SAdmin");
  const isGuest = !!token?.user?.isGuest;

  // ── /header-only ───────────────────────────────────────────────────────────
  if (pathname.startsWith("/header-only")) {
    const response = NextResponse.next();
    response.headers.delete("X-Frame-Options");
    const extraAncestors = (process.env.ALLOWED_FRAME_ANCESTORS || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .join(" ");
    const devAncestors =
      process.env.NODE_ENV !== "production"
        ? " http://localhost:* http://127.0.0.1:*"
        : "";
    response.headers.set(
      "Content-Security-Policy",
      `frame-ancestors 'self' https://nobstacle.com https://www.nobstacle.com ${getAllowedExtensionFrameAncestors()}${extraAncestors ? " " + extraAncestors : ""}${devAncestors}`
    );
    // Restrict credentialed CORS to Nobstacle domains and pinned/valid Chrome extension origins only
    const origin = req.headers.get("origin");
    const isAllowedCorsOrigin = Boolean(
      origin && isTrustedNobstacleOrigin(origin, req.nextUrl.origin)
    );
    if (origin && isAllowedCorsOrigin) {
      response.headers.set("Access-Control-Allow-Origin", origin);
      response.headers.set("Access-Control-Allow-Credentials", "true");
      response.headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      response.headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
      response.headers.set("Vary", "Origin");
    }
    return response;
  }

  // ── Public paths ───────────────────────────────────────────────────────────
  const publicPaths = [
    "/",
    "/home",
    "/privacy",
    "/terms",
    "/login",
    "/register",
    "/display",
    "/registeration",
    "/Upselling",
    "/Screens",
    "/Whatsapp",
    "/whatsapp",
    "/blog",
  ];
  const isPublicPath = publicPaths.includes(pathname) || pathname.startsWith("/blog");

  // ── /api/auth/register — SAdmin only ──────────────────────────────────────
  if (pathname === "/api/auth/register") {
    if (!isAuthenticated || !isSAdmin) {
      if (req.method === "GET") {
        if (isAuthenticated) {
          url.pathname = isUser || isGuest ? "/client" : "/dashboard/text";
          if (isUser || isGuest) url.searchParams.set("station", String(token?.user?.stationNo ?? "1"));
        } else {
          url.pathname = "/";
        }
        return NextResponse.redirect(url);
      }
      return NextResponse.json(
        { error: "Unauthorized. Only Super Admins can access this endpoint." },
        { status: 403 }
      );
    }
  }

  // ── NextAuth routes ────────────────────────────────────────────────────────
  if (pathname.startsWith("/api/auth")) {
    const response = NextResponse.next();
  if (
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/client") ||
    pathname.startsWith("/onboard")
  ) {
    response.headers.set("Cache-Control", "private, no-store");
  }
  return response;
  }

  // ── Require auth ───────────────────────────────────────────────────────────
  if (!isPublicPath && !isAuthenticated) {
    if (process.env.DEBUG_MIDDLEWARE) console.log("❌ Unauthenticated, redirecting to /:", pathname);
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  // ── /api/user — SAdmin write ───────────────────────────────────────────────
  if (pathname.startsWith("/api/user") || pathname === "/api/users") {
    if (req.method !== "GET" && (!isAuthenticated || !isSAdmin)) {
      return NextResponse.json(
        { error: "Unauthorized. Only Super Admins can create or modify users." },
        { status: 403 }
      );
    }
  }

  // ── /api/companies — SAdmin write ─────────────────────────────────────────
  if (pathname.startsWith("/api/companies") || pathname === "/api/company") {
    if (req.method !== "GET" && (!isAuthenticated || !isSAdmin)) {
      return NextResponse.json(
        { error: "Unauthorized. Only Super Admins can create or modify companies." },
        { status: 403 }
      );
    }
  }

  // ── Homepage redirects ─────────────────────────────────────────────────────
  if (pathname === "/") {
    if (url.searchParams.get("loggedOut")) {
      // Do NOT expire cookies on GET (prevents cross-site logout CSRF); POST /api/auth/clear-session already cleared them
      const response = NextResponse.next();
      response.headers.set("Cache-Control", "no-store");
      return response;
    }
    if (!isAuthenticated) return NextResponse.next();
    if (!isCompanyExist) {
      url.pathname = "/onboard/create-company";
      return NextResponse.redirect(url);
    }
    if (isSAdmin) {
      url.pathname = "/dashboard/register";
      return NextResponse.redirect(url);
    }
    if (isUser || isGuest) {
      url.pathname = "/client";
      url.searchParams.set("station", String(token?.user?.stationNo ?? "1"));
      return NextResponse.redirect(url);
    }
    if (isAdmin || isStaff) {
      url.pathname = "/dashboard/text";
      return NextResponse.redirect(url);
    }
  }

  if (pathname === "/register" && isAuthenticated) {
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  // ── /dashboard ─────────────────────────────────────────────────────────────
  if (pathname.startsWith("/dashboard")) {
    if (isGuest) {
      url.pathname = "/client";
      url.searchParams.set("station", String(token?.user?.stationNo ?? "1"));
      return NextResponse.redirect(url);
    }
    if (
      pathname.startsWith("/dashboard/asignForms") ||
      pathname.startsWith("/dashboard/register") ||
      pathname.startsWith("/dashboard/companies") ||
      pathname.startsWith("/dashboard/whatsappMetaAccounts") ||
      pathname.startsWith("/dashboard/device-library") ||
      pathname.startsWith("/dashboard/blogs")
    ) {
      if (!isAuthenticated || !isSAdmin) {
        url.pathname = isUser ? "/client" : "/dashboard/text";
        if (isUser) url.searchParams.set("station", String(token?.user?.stationNo ?? "1"));
        return NextResponse.redirect(url);
      }
    } else if (isSAdmin && isAuthenticated) {
      url.pathname = "/dashboard/register";
      return NextResponse.redirect(url);
    }
    if (isAuthenticated && pathname === "/dashboard" && (isAdmin || isStaff)) {
      url.pathname = "/dashboard/text";
      return NextResponse.redirect(url);
    }
    if (isAuthenticated && pathname === "/dashboard/settings" && isStaff) {
      url.pathname = "/dashboard/text";
      return NextResponse.redirect(url);
    }
    if (isAuthenticated && isUser) {
      url.pathname = "/client";
      url.searchParams.set("station", String(token?.user?.stationNo ?? "1"));
      return NextResponse.redirect(url);
    }
  }

  // ── /client ────────────────────────────────────────────────────────────────
  if (pathname.startsWith("/client")) {
    if (isAuthenticated) {
      if (isSAdmin) {
        url.pathname = "/dashboard/register";
        return NextResponse.redirect(url);
      }
      if (isAdmin || isStaff) {
        url.pathname = "/dashboard/text";
        return NextResponse.redirect(url);
      }
      // isUser and isGuest both allowed through — always pin station so
      // client screens never default to station 1 after pairing to 2/3.
      if ((isUser || isGuest) && !url.searchParams.get("station")) {
        url.searchParams.set("station", String(token?.user?.stationNo ?? "1"));
        return NextResponse.redirect(url);
      }
    }
  }

  // ── /onboard ───────────────────────────────────────────────────────────────
  if (pathname === "/onboard/create-company") {
    if (isAuthenticated && isCompanyExist) {
      url.pathname = "/";
      return NextResponse.redirect(url);
    }
  }

  const response = NextResponse.next();
  if (
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/client") ||
    pathname.startsWith("/onboard")
  ) {
    response.headers.set("Cache-Control", "private, no-store");
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:jpg|jpeg|gif|png|svg|ico|webp|xml|txt|mp4|webm|ogg|mp3|wav|flac|aac|woff|woff2|eot|ttf|otf|css|js|json)).*)",
  ],
};
