import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getPayslip, getProfile } from "@/lib/quickcheck";
import { readSession } from "@/lib/session";
import { hasPrivateFeatureUnlock, isPrivateFeatureOwner } from "@/lib/private-feature-gate";
import { extractPayslipDeductions } from "@/lib/payslip-deductions";

export async function GET(request: NextRequest) {
  const session = await readSession();
  if (!session) return NextResponse.json({ ok: false, message: "Session expired." }, { status: 401 });
  const periodId = z.string().min(1).max(128).safeParse(request.nextUrl.searchParams.get("periodId"));
  if (!periodId.success) return NextResponse.json({ ok: false, message: "A payroll period is required." }, { status: 400 });
  try {
    if (isPrivateFeatureOwner(session.email) && !(await hasPrivateFeatureUnlock(session.csrf))) {
      return NextResponse.json({ ok: false, message: "Private feature password required." }, { status: 401 });
    }
    let employeeId = session.employeeId;
    if (!employeeId) {
      const profile = await getProfile(session.token);
      const value = profile?.EmployeeId ?? profile?.employeeId ?? profile?.Id ?? profile?.id;
      if (typeof value === "string" || typeof value === "number") employeeId = String(value);
    }
    if (!employeeId) return NextResponse.json({ ok: false, message: "Employee ID is unavailable." }, { status: 400 });
    const html = await getPayslip(session.token, periodId.data, employeeId);
    return NextResponse.json({ ok: true, ...extractPayslipDeductions(html) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return NextResponse.json({ ok: false, message: error instanceof Error ? error.message : "Unable to calculate deductions." }, { status: 502 });
  }
}
