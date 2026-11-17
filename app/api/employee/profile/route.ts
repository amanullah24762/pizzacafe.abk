import { NextResponse } from "next/server";
import { getProfile } from "@/lib/quickcheck";
import { readSession } from "@/lib/session";

export async function GET() {
  const session = await readSession();
  if (!session) return NextResponse.json({ ok: false, message: "Session expired." }, { status: 401 });
  try {
    const profile = await getProfile(session.token);
    return NextResponse.json({ ok: true, profile: profile ?? {} });
  } catch (error) {
    return NextResponse.json({ ok: false, message: error instanceof Error ? error.message : "Unable to load profile." }, { status: 502 });
  }
}
