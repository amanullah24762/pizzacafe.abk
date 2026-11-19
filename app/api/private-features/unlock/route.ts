import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { jsonError } from "@/lib/api-response";
import { clientKey, hasSameOrigin, rateLimit } from "@/lib/security";
import { readSession } from "@/lib/session";
import { createPrivateFeatureToken, hasPrivateFeatureUnlock, isPrivateFeatureOwner, PRIVATE_FEATURE_COOKIE, PRIVATE_FEATURE_TTL_SECONDS, verifyPrivateFeaturesPassword } from "@/lib/private-feature-gate";

const schema = z.object({ password: z.string().min(1).max(256) });

export async function GET() {
  const session = await readSession();
  if (!session) return NextResponse.json({ ok: false, message: "Authentication required." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  if (!isPrivateFeatureOwner(session.email)) return NextResponse.json({ ok: false, message: "You are not authorized to unlock these features." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  try {
    return NextResponse.json({ ok: true, unlocked: await hasPrivateFeatureUnlock(session.csrf) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ ok: false, message: "Private feature protection is not configured on this deployment." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return jsonError("Invalid request origin.", 403);
  if (!rateLimit(`private-feature:${clientKey(request)}`, 5, 60_000)) return jsonError("Too many attempts. Please wait one minute.", 429);
  const session = await readSession();
  if (!session) return jsonError("Authentication required.", 401);
  if (!isPrivateFeatureOwner(session.email)) return jsonError("You are not authorized to unlock these features.", 403);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("Enter the private features password.", 400);

  try {
    if (!(await verifyPrivateFeaturesPassword(parsed.data.password))) return jsonError("Incorrect password.", 401);
    const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    response.cookies.set(PRIVATE_FEATURE_COOKIE, await createPrivateFeatureToken(session.csrf), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: PRIVATE_FEATURE_TTL_SECONDS,
    });
    return response;
  } catch {
    return jsonError("Private feature protection is not configured on this deployment.", 503);
  }
}
