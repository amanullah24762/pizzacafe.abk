import { NextResponse } from "next/server";
import { getAttendanceLocations } from "@/lib/quickcheck";
import { readSession } from "@/lib/session";

export async function GET() {
  const session = await readSession();
  if (!session) return NextResponse.json({ ok: false, message: "Session expired." }, { status: 401 });
  try {
    const result = await getAttendanceLocations(session.token);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return NextResponse.json({ ok: false, message: error instanceof Error ? error.message : "Unable to load attendance locations." }, { status: 502 });
  }
}
