import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { readSession, validCsrf } from "@/lib/session";
import { hasSameOrigin } from "@/lib/security";
import { jsonError } from "@/lib/api-response";
import { DEFAULT_LATE_TIME, readLateTime, saveLateTime } from "@/lib/attendance-settings-store";

const schema = z.object({ lateTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) });

export async function GET() {
  const session = await readSession();
  if (!session) return jsonError("Session expired.", 401);
  try {
    return NextResponse.json({ ok: true, lateTime: await readLateTime(session.email) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ ok: true, lateTime: DEFAULT_LATE_TIME, persisted: false }, { headers: { "Cache-Control": "private, no-store" } });
  }
}

export async function POST(request: NextRequest) {
  const session = await readSession();
  if (!session) return jsonError("Session expired.", 401);
  if (!hasSameOrigin(request) || !validCsrf(session, request.headers.get("x-csrf-token"))) return jsonError("Invalid security token.", 403);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("Choose a valid late time.", 400);
  try {
    await saveLateTime(session.email, parsed.data.lateTime);
    return NextResponse.json({ ok: true, lateTime: parsed.data.lateTime });
  } catch {
    return jsonError("Unable to save the late time. Check the Redis configuration.", 503);
  }
}
