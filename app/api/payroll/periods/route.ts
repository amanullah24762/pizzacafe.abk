import { NextResponse } from "next/server";
import { getPayrollPeriods } from "@/lib/quickcheck";
import { readSession } from "@/lib/session";

export async function GET() {
  const session = await readSession();
  if (!session) return NextResponse.json({ ok: false, message: "Session expired." }, { status: 401 });
  try {
    const periods = await getPayrollPeriods(session.token);
    return NextResponse.json({ ok: true, periods });
  } catch (error) {
    return NextResponse.json({ ok: false, message: error instanceof Error ? error.message : "Unable to load payroll periods." }, { status: 502 });
  }
}
