import { NextRequest, NextResponse } from "next/server";
import { encode } from "next-auth/jwt";
import { buildSessionCookie } from "../../../../lib/session-cookies";

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const token = searchParams.get("token");

  // Use BACKEND_URL (server-side only) — NEXT_PUBLIC_ vars may be undefined
  // in Route Handlers at runtime since they are baked in at build time.
  // Add BACKEND_URL=https://nobstacle-production-d145.up.railway.app to your env.
  const backendUrl =
    process.env.BACKEND_URL ||
    process.env.NEXT_PUBLIC_BACKEND_URL ||
    "http://localhost:3001";

  const safeToken = token?.trim() || "";
  const maskedToken = safeToken ? `${safeToken.slice(0, 6)}***` : "(empty)";
  console.log("[PairingLogin] START — token:", maskedToken);

  // Strictly validate pairing token format to prevent path traversal / SSRF in backend fetch URLs
  if (!safeToken || !/^[0-9a-fA-F-]{16,128}$/.test(safeToken)) {
    return redirectWithError(req, "missing_token");
  }

  const encodedTokenParam = encodeURIComponent(safeToken);

  try {
    // ── Step 1: Validate pairing token ──────────────────────────────────────
    const validateUrl = `${backendUrl}/api/v1/pairing/validate/${encodedTokenParam}`;
    const validateRes = await fetch(validateUrl, { cache: "no-store" });

    if (!validateRes.ok) {
      console.error("[PairingLogin] Step 1 failed:", validateRes.status);
      return redirectWithError(req, "pairing_expired");
    }

    const session = await validateRes.json();

    // Guard: validate returned {} due to missing res.send() in controller
    if (!session || typeof session.stationNo === "undefined") {
      console.error("[PairingLogin] Step 1 returned empty/invalid session");
      return redirectWithError(req, "pairing_expired");
    }

    // ── Step 2: Exchange for guest JWT ───────────────────────────────────────
    const guestTokenUrl = `${backendUrl}/api/v1/pairing/guest-token/${encodedTokenParam}`;

    const guestTokenRes = await fetch(guestTokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // Send explicit empty object — Fastify rejects Content-Type: application/json
      // with no body (FST_ERR_CTP_EMPTY_JSON_BODY)
      body: JSON.stringify({}),
      cache: "no-store",
    });

    if (!guestTokenRes.ok) {
      console.error("[PairingLogin] Step 2 failed:", guestTokenRes.status);
      return redirectWithError(req, "pairing_failed");
    }

    const guestTokenBody = await guestTokenRes.json();
    const { accessToken, user } = guestTokenBody;

    if (!accessToken || !user) {
      console.error("[PairingLogin] Step 2 missing required fields");
      return redirectWithError(req, "pairing_failed");
    }

    // ── Step 3: Encode NextAuth JWT ──────────────────────────────────────────
    const nowSeconds = Math.floor(Date.now() / 1000);
    const expiresInSeconds = Math.max(60, Math.floor(session.expiresInMs / 1000));

    const nextAuthToken = {
      iat: nowSeconds,
      exp: nowSeconds + expiresInSeconds,
      jti: crypto.randomUUID(),
      user: {
        ...user,
        backendTokens: {
          at: accessToken,
          rt: null,
          rtc: null,
          expiresIn: Date.now() + session.expiresInMs,
        },
        isGuest: true,
        pairingToken: token,
        stationNo: Number(session.stationNo),
      },
    };

    const secret = process.env.NEXTAUTH_SECRET;
    if (!secret && process.env.NODE_ENV === "production") {
      throw new Error("NEXTAUTH_SECRET is required in production");
    }
    const encodedToken = await encode({
      token: nextAuthToken,
      secret: secret || "dev-only-insecure-secret-do-not-use-in-prod",
      maxAge: expiresInSeconds,
    });
    console.log("[PairingLogin] Step 3 OK — encoded length:", encodedToken?.length);

    const stationNo = Number(session.stationNo);
    const destination = `/client?station=${stationNo}`;
    const cookieParts = buildSessionCookie(encodedToken, expiresInSeconds);

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Connecting...</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      background: #3b5998;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      color: white;
    }
    .spinner {
      width: 48px;
      height: 48px;
      border: 4px solid rgba(255,255,255,0.3);
      border-top-color: white;
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
      margin-bottom: 24px;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
    h2 { font-size: 20px; font-weight: 600; margin-bottom: 8px; }
    p  { font-size: 14px; opacity: 0.75; }
  </style>
</head>
<body>
  <div class="spinner"></div>
  <h2>Connecting to session...</h2>
  <p>Station ${stationNo} &middot; Please wait</p>
  <script>
    setTimeout(function () {
      window.location.replace(${JSON.stringify(destination)});
    }, 500);
  </script>
</body>
</html>`;

    console.log("[PairingLogin] SUCCESS — serving HTML, destination:", destination);

    return new NextResponse(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Set-Cookie": cookieParts,
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    });
  } catch (err: any) {
    console.error("[PairingLogin] UNEXPECTED ERROR:", err?.message);
    console.error("[PairingLogin] Stack:", err?.stack);
    return redirectWithError(req, "pairing_error");
  }
}

function redirectWithError(req: NextRequest, errorCode: string): NextResponse {
  console.error("[PairingLogin] Error redirect:", errorCode);
  const url = new URL("/", req.url);
  url.searchParams.set("error", errorCode);
  return NextResponse.redirect(url);
}
