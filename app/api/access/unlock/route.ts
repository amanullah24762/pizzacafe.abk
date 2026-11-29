import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ACCESS_COOKIE, ACCESS_SECONDS, createAccessToken } from "@/lib/access-gate";
import { jsonError } from "@/lib/api-response";
import { clientKey, hasSameOrigin, rateLimit } from "@/lib/security";

const schema = z.object({ password: z.string().min(1).max(128) });
function equal(left: string, right: string) {
  const length = Math.max(left.length, right.length); let difference = left.length ^ right.length;
  for (let index = 0; index < length; index += 1) difference |= (left.charCodeAt(index) || 0) ^ (right.charCodeAt(index) || 0);
  return difference === 0;
}

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return jsonError("Invalid request origin.", 403);
  if (!rateLimit(`access:${clientKey(request)}`, 5, 60_000)) return jsonError("Too many attempts. Please wait one minute.", 429);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("Enter the access password.");
  const configured = process.env.PORTAL_ACCESS_PASSWORD ?? "24762";
  if (!equal(parsed.data.password, configured)) return jsonError("Incorrect access password.", 401);
  try {
    const accessToken = await createAccessToken();
    const response = NextResponse.json({ ok: true, redirectTo: "/login" });
    response.cookies.set(ACCESS_COOKIE, accessToken, {
      httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: ACCESS_SECONDS,
    });
    return response;
  } catch {
    return jsonError("Portal access is not configured on this deployment. Set SESSION_SECRET to a random value of at least 32 characters, then redeploy.", 500);
  }
}
