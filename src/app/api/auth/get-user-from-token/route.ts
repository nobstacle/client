// app/api/auth/get-user-from-token/route.ts

import { NextRequest, NextResponse } from "next/server";
import { decode } from "next-auth/jwt";

export async function POST(req: NextRequest) {
  try {
    // Reject cross-origin calls from untrusted websites
    const origin = req.headers.get("origin");
    if (origin) {
      const isTrusted =
        origin === "https://nobstacle.com" ||
        origin === "https://www.nobstacle.com" ||
        origin.startsWith("chrome-extension://") ||
        (process.env.NODE_ENV !== "production" &&
          (origin.startsWith("http://localhost:") || origin.startsWith("http://127.0.0.1:")));
      if (!isTrusted) {
        return NextResponse.json(
          { authenticated: false, error: "Origin not allowed" },
          { status: 403 }
        );
      }
    }

    const { sessionToken } = await req.json();
    
    if (!sessionToken || typeof sessionToken !== "string") {
      return NextResponse.json({ 
        authenticated: false, 
        error: 'No session token provided' 
      }, { status: 401 });
    }

    const secret = process.env.NEXTAUTH_SECRET;
    if (!secret && process.env.NODE_ENV === "production") {
      return NextResponse.json(
        { authenticated: false, error: "Server authentication misconfigured" },
        { status: 500 }
      );
    }

    // Decode the JWE token
    const decoded = await decode({
      token: sessionToken,
      secret: secret || "dev-only-insecure-secret-do-not-use-in-prod",
    });

    if (!decoded) {
      return NextResponse.json({ 
        authenticated: false,
        error: 'Invalid session token'
      }, { status: 401 });
    }

    // Check expiration
    const exp = typeof decoded.exp === 'string' ? parseInt(decoded.exp, 10) : Number(decoded.exp);
    if (exp && exp * 1000 < Date.now()) {
      return NextResponse.json({ 
        authenticated: false,
        error: 'Session expired'
      }, { status: 401 });
    }

    const user: any = decoded.user;

    if (!user) {
      return NextResponse.json({ 
        authenticated: false,
        error: 'No user data in token'
      }, { status: 401 });
    }

    // Never expose long-lived refresh token (rtc / rt) out of the encrypted NextAuth JWE boundary
    const { rtc: _rtc, rt: _rt, ...safeBackendTokens } = user.backendTokens || {};
    const safeUser = {
      ...user,
      backendTokens: safeBackendTokens,
    };

    return NextResponse.json(
      {
        authenticated: true,
        user: safeUser,
        backendTokens: safeBackendTokens,
      },
      { headers: { "Cache-Control": "no-store" } }
    );

  } catch (error) {
    console.error('[get-user-from-token] Error:', error instanceof Error ? error.message : 'Unknown error');
    return NextResponse.json({ 
      authenticated: false, 
      error: 'Failed to decode token'
    }, { status: 500 });
  }
}