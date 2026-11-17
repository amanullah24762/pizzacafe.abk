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
    const response = await fetch(`${quickCheckEnv().QUICKCHECK_BASE_URL}/api/Employee/Logout`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json", token: session.token },
      body: "{}", cache: "no-store", signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) return jsonError("QuickCheck could not complete logout. Please retry.", 502);
    await clearSession();
    return NextResponse.json({ ok: true });
  } catch {
    return jsonError("Unable to contact QuickCheck logout API.", 502);
  }
}
