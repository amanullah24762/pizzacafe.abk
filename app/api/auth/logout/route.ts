import { NextRequest, NextResponse } from "next/server";
import { clearSession, readSession, validCsrf } from "@/lib/session";
import { hasSameOrigin } from "@/lib/security";
import { jsonError } from "@/lib/api-response";
import { quickCheckEnv } from "@/lib/env";
import { ACCESS_COOKIE } from "@/lib/access-gate";

function loggedOutResponse(upstreamLogoutConfirmed: boolean, message: string) {
  const response = NextResponse.json({ ok: true, upstreamLogoutConfirmed, message });
  response.cookies.set(ACCESS_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires: new Date(0) });
  return response;
}

export async function POST(request: NextRequest) {
  const session = await readSession();
  if (!session) return jsonError("Session expired.", 401);
  if (!hasSameOrigin(request) || !validCsrf(session, request.headers.get("x-csrf-token"))) return jsonError("Invalid security token.", 403);
  try {
    const environment = quickCheckEnv();
    const response = await fetch(`${environment.QUICKCHECK_BASE_URL}/api/Employee/Logout`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json", token: session.token },
      body: "{}", cache: "no-store", signal: AbortSignal.timeout(15_000),
    });
    await clearSession();
    return loggedOutResponse(response.ok, response.ok ? "Signed out." : "Local session cleared; QuickCheck logout was not confirmed.");
  } catch {
    await clearSession();
    return loggedOutResponse(false, "Local session cleared; QuickCheck logout was unavailable.");
  }
}
