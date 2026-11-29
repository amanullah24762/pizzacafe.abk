import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { employeeIdFromToken, login, nameFromToken } from "@/lib/quickcheck";
import { writeSession } from "@/lib/session";
import { clientKey, hasSameOrigin, rateLimit } from "@/lib/security";
import { jsonError } from "@/lib/api-response";
import { recordSuccessfulLogin } from "@/lib/login-activity-store";
import { parseLoginDevice } from "@/lib/login-device";

const schema = z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(256) });

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return jsonError("Invalid request origin.", 403);
  if (!rateLimit(`login:${clientKey(request)}`, 5, 60_000)) return jsonError("Too many login attempts. Please wait a minute.", 429);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("Enter a valid email and password.");
  try {
    const token = await login(parsed.data.email, parsed.data.password);
    const name = nameFromToken(token); const employeeId = employeeIdFromToken(token); const email = parsed.data.email.toLowerCase();
    const device = parseLoginDevice(request.headers.get("user-agent") ?? "", request.headers.get("sec-ch-ua-model"), request.headers.get("sec-ch-ua-platform"), request.headers.get("sec-ch-ua-platform-version"));
    // Login activity is auxiliary; a Redis outage or missing local Redis config
    // must not prevent an otherwise valid employee login.
    await recordSuccessfulLogin(email, device).catch((error) => {
      console.warn("Unable to record successful login activity.", error);
    });
    await writeSession({ email, name, employeeId, token, csrf: crypto.randomUUID(), deviceInfo: device, attendanceState: "not_checked_in" });
    return NextResponse.json({ ok: true, redirectTo: "/dashboard" });
  } catch (error) {
    console.error("Employee sign-in failed.", error);
    const detail = error instanceof Error ? error.message : "";
    const message = detail
      ? detail
      : error instanceof DOMException && error.name === "TimeoutError"
        ? "QuickCheck login API timed out."
        : "Unable to complete sign-in. Please try again later.";
    return jsonError(message, 502);
  }
}
