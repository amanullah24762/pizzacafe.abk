import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { employeeIdFromToken, login, nameFromToken } from "@/lib/quickcheck";
import { writeSession } from "@/lib/session";
import { clientKey, hasSameOrigin, rateLimit } from "@/lib/security";
import { jsonError } from "@/lib/api-response";
import { recordLogin } from "@/lib/login-audit";

const schema = z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(256) });

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return jsonError("Invalid request origin.", 403);
  if (!rateLimit(`login:${clientKey(request)}`, 5, 60_000)) return jsonError("Too many login attempts. Please wait a minute.", 429);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("Enter a valid email and password.");
  try {
    const token = await login(parsed.data.email, parsed.data.password);
    const name = nameFromToken(token); const employeeId = employeeIdFromToken(token); const email = parsed.data.email.toLowerCase();
    await writeSession({ email, name, employeeId, token, csrf: crypto.randomUUID(), attendanceState: "not_checked_in" });
    recordLogin({ email, name, employeeId, loggedInAt: new Date().toISOString() });
    return NextResponse.json({ ok: true, redirectTo: "/dashboard" });
  } catch (error) {
    const message = error instanceof Error && error.message.includes("SESSION_SECRET") ? error.message : error instanceof DOMException && error.name === "TimeoutError" ? "QuickCheck login API timed out." : error instanceof Error ? error.message : "Unable to connect to QuickCheck login API.";
    return jsonError(message, 502);
  }
}
