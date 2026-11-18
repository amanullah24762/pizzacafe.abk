import { NextRequest, NextResponse } from "next/server";
import { clearSession, readSession, validCsrf } from "@/lib/session";
import { hasSameOrigin } from "@/lib/security";
import { jsonError } from "@/lib/api-response";
import { quickCheckEnv } from "@/lib/env";

export async function POST(request: NextRequest) {
  const session = await readSession();
  if (!session) return jsonError("Session expired.", 401);
  if (!hasSameOrigin(request) || !validCsrf(session, request.headers.get("x-csrf-token"))) return jsonError("Invalid security token.", 403);
  try {
    const environment = quickCheckEnv();
    const response = await fetch(`${environment.QUICKCHECK_BASE_URL}/api/Employee/Logout`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json", token: session.token, ...(environment.QUICKCHECK_PROTECTION_BYPASS ? { "x-vercel-protection-bypass": environment.QUICKCHECK_PROTECTION_BYPASS } : {}) },
      body: "{}", cache: "no-store", signal: AbortSignal.timeout(15_000),
    });
    await clearSession();
    return NextResponse.json({ ok: true, upstreamLogoutConfirmed: response.ok, message: response.ok ? "Signed out." : "Local session cleared; QuickCheck logout was not confirmed." });
  } catch {
    await clearSession();
    return NextResponse.json({ ok: true, upstreamLogoutConfirmed: false, message: "Local session cleared; QuickCheck logout was unavailable." });
  }
}
