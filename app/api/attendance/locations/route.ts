import { NextResponse } from "next/server";
import { scanAttendanceLocations } from "@/lib/quickcheck";
import { readSession } from "@/lib/session";

export async function GET() {
  const session = await readSession();
  if (!session) return NextResponse.json({ ok: false, message: "Session expired." }, { status: 401 });
  try {
    const locations = await scanAttendanceLocations(session.token);
    return NextResponse.json({
      ok: true,
      locations,
      allowedBranches: locations.filter((location) => location.mobileAttendanceAllowed === true).map((location) => location.name),
      permissionKnown: locations.some((location) => location.mobileAttendanceAllowed !== null),
    });
  } catch (error) {
    return NextResponse.json({ ok: false, message: error instanceof Error ? error.message : "Unable to load attendance locations." }, { status: 502 });
  }
}
