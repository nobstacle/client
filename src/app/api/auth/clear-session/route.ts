import { NextRequest, NextResponse } from "next/server";
import { applyExpiredAuthCookies } from "../../../../lib/session-cookies";
import { isTrustedNobstacleOrigin } from "@/lib/trusted-origins";

function isAllowedLogoutRequest(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (origin) {
    return isTrustedNobstacleOrigin(origin, request.nextUrl.origin);
  }
  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "same-site" && secFetchSite !== "none") {
    return false;
  }
  return true;
}

export async function POST(request: NextRequest) {
  if (!isAllowedLogoutRequest(request)) {
    return NextResponse.json(
      { ok: false, error: "Cross-site logout request rejected" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const response = NextResponse.json({ ok: true });
  applyExpiredAuthCookies(response.headers);
  response.headers.set("Cache-Control", "no-store");
  return response;
}

// Disallow GET logout to prevent cross-site logout CSRF via <img>/<link> tags
export async function GET() {
  return NextResponse.json(
    { ok: false, error: "Method Not Allowed. Use POST." },
    { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } },
  );
}
