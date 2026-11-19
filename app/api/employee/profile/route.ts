import { NextResponse } from "next/server";
import { getProfile } from "@/lib/quickcheck";
import { readSession } from "@/lib/session";
import { getLatestLoginActivityForEmployee } from "@/lib/login-activity-store";

export async function GET() {
  const session = await readSession();
  if (!session) return NextResponse.json({ ok: false, message: "Session expired." }, { status: 401 });
  try {
    const profile = await getProfile(session.token);
    const latestLoginDevice = await getLatestLoginActivityForEmployee(session.email).catch(() => null);
    return NextResponse.json({ ok: true, profile: profile ?? {}, latestLoginDevice }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return NextResponse.json({ ok: false, message: error instanceof Error ? error.message : "Unable to load profile." }, { status: 502 });
  }
}
