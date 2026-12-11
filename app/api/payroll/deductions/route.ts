import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getPayrollPeriods, getPayslip, getProfile } from "@/lib/quickcheck";
import { readSession } from "@/lib/session";
import { hasPrivateFeatureUnlock, isPrivateFeatureOwner } from "@/lib/private-feature-gate";
import { extractPayslipDeductions } from "@/lib/payslip-deductions";

function normalized(key: string) {
  return key.replace(/[^a-z0-9]/gi, "").toLowerCase();
}

function payrollPeriodId(value: unknown, depth = 0): string {
  if (depth > 6 || value === null || value === undefined) return "";
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = payrollPeriodId(item, depth + 1);
      if (found) return found;
    }
    return "";
  }
  if (typeof value !== "object") return "";
  const wanted = new Set(["periodid", "payrollperiodid", "salaryperiodid"]);
  const entries = Object.entries(value as Record<string, unknown>);
  for (const [key, item] of entries) {
    if (wanted.has(normalized(key)) && (typeof item === "string" || typeof item === "number") && String(item).trim()) return String(item).trim();
  }
  for (const [, item] of entries) {
    const found = payrollPeriodId(item, depth + 1);
    if (found) return found;
  }
  return "";
}

async function scanPeriodGrossSalaries(token: string, employeeId: string, periodIds: string[]) {
  const results: Array<{ periodId: string; grossSalary: number }> = [];
  const settled = await Promise.allSettled(periodIds.map(async (id) => {
    const details = extractPayslipDeductions(await getPayslip(token, id, employeeId));
    return details.grossSalary === null ? null : { periodId: id, grossSalary: details.grossSalary };
  }));
  settled.forEach((item) => {
    if (item.status === "fulfilled" && item.value) results.push(item.value);
  });
  return results;
}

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
    const [html, periods] = await Promise.all([
      getPayslip(session.token, periodId.data, employeeId),
      getPayrollPeriods(session.token),
    ]);
    const selected = extractPayslipDeductions(html);
    const allPeriodIds = [...new Set([periodId.data, ...periods.map((period) => payrollPeriodId(period)).filter(Boolean)])];
    const grossSalaries = [
      ...(selected.grossSalary === null ? [] : [{ periodId: periodId.data, grossSalary: selected.grossSalary }]),
      ...await scanPeriodGrossSalaries(session.token, employeeId, allPeriodIds.filter((id) => id !== periodId.data)),
    ];
    const highestGrossSalary = grossSalaries.length > 0
      ? Math.max(...grossSalaries.map((item) => item.grossSalary))
      : selected.grossSalary;
    const highestGrossDeduction = highestGrossSalary !== null && selected.netSalary !== null
      ? Math.max(0, highestGrossSalary - selected.netSalary)
      : selected.totalDeductions;
    return NextResponse.json({
      ok: true,
      ...selected,
      periodGrossSalary: selected.grossSalary,
      grossSalary: highestGrossSalary,
      highestGrossSalary,
      totalDeductions: highestGrossDeduction,
      payslipTotalDeductions: selected.totalDeductions,
      totalSource: highestGrossSalary !== null && selected.netSalary !== null ? "highest-gross-minus-net" : selected.totalSource,
      scannedPeriodCount: allPeriodIds.length,
      grossPeriodCount: grossSalaries.length,
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return NextResponse.json({ ok: false, message: error instanceof Error ? error.message : "Unable to calculate deductions." }, { status: 502 });
  }
}
