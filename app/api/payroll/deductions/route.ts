import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAttendanceRange, getPayrollPeriods, getPayslip, getProfile } from "@/lib/quickcheck";
import { readSession } from "@/lib/session";
import { hasPrivateFeatureUnlock, isPrivateFeatureOwner } from "@/lib/private-feature-gate";
import { extractPayslipDeductions } from "@/lib/payslip-deductions";
import { readCustomGrossSalary } from "@/lib/payroll-settings-store";
import { readLateTime } from "@/lib/attendance-settings-store";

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

function nestedText(value: unknown, keys: string[], depth = 0): string {
  if (depth > 6 || value === null || value === undefined) return "";
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = nestedText(item, keys, depth + 1);
      if (found) return found;
    }
    return "";
  }
  if (typeof value !== "object") return "";
  const wanted = new Set(keys.map(normalized));
  const entries = Object.entries(value as Record<string, unknown>);
  for (const [key, item] of entries) {
    if (wanted.has(normalized(key)) && (typeof item === "string" || typeof item === "number") && String(item).trim()) {
      return String(item).trim();
    }
  }
  for (const [, item] of entries) {
    const found = nestedText(item, keys, depth + 1);
    if (found) return found;
  }
  return "";
}

function parsePayrollDate(value: string) {
  if (!value) return null;
  const dotNet = value.match(/\/Date\((-?\d+)/);
  if (dotNet) {
    const date = new Date(Number(dotNet[1]));
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const dayFirst = value.match(/^([0-3]?\d)[-/]([01]?\d)[-/](\d{4})/);
  const date = dayFirst
    ? new Date(Date.UTC(Number(dayFirst[3]), Number(dayFirst[2]) - 1, Number(dayFirst[1])))
    : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function payrollPeriodDays(period: unknown) {
  const fromText = nestedText(period, ["FromDate", "StartDate", "PeriodStartDate", "PayrollFromDate"]);
  const toText = nestedText(period, ["ToDate", "EndDate", "PeriodEndDate", "PayrollToDate"]);
  const from = parsePayrollDate(fromText);
  const to = parsePayrollDate(toText);
  const periodDate = parsePayrollDate(nestedText(period, ["PeriodDate", "PayrollDate", "SalaryMonth"]));
  const yearText = nestedText(period, ["Year", "PayrollYear", "PeriodYear"]);
  const monthText = nestedText(period, ["Month", "PayrollMonth", "PeriodMonth", "MonthName", "PayrollMonthName"]);
  const namedPeriod = nestedText(period, ["PeriodName", "PayrollPeriodName", "SalaryMonth", "Title", "Name", "Label"]);
  const namedDate = parsePayrollDate(namedPeriod);
  const numericYear = Number(yearText);
  const numericMonth = Number(monthText);
  const monthNames = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  const namedMonth = monthNames.findIndex((name) => monthText.toLowerCase().includes(name) || namedPeriod.toLowerCase().includes(name));
  const yearMatch = `${yearText} ${namedPeriod}`.match(/\b(20\d{2})\b/);
  const fieldDate = Number.isInteger(numericYear) && numericYear >= 2000 && numericYear <= 2100 && numericMonth >= 1 && numericMonth <= 12
    ? new Date(Date.UTC(numericYear, numericMonth - 1, 1))
    : namedMonth >= 0 && yearMatch
      ? new Date(Date.UTC(Number(yearMatch[1]), namedMonth, 1))
      : null;
  const endMonth = to ?? periodDate ?? namedDate ?? fieldDate ?? (from ? new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 1)) : null);
  if (endMonth) {
    const fromDay = Date.UTC(endMonth.getUTCFullYear(), endMonth.getUTCMonth() - 1, 26);
    const toDay = Date.UTC(endMonth.getUTCFullYear(), endMonth.getUTCMonth(), 25);
    const days = Math.floor((toDay - fromDay) / 86_400_000) + 1;
    if (days >= 28 && days <= 31) {
      return {
        days,
        source: "26-to-25-cycle" as const,
        fromDate: new Date(fromDay).toISOString().slice(0, 10),
        toDate: new Date(toDay).toISOString().slice(0, 10),
      };
    }
  }
  return { days: 30, source: "30-day-fallback" as const, fromDate: null, toDate: null };
}

function attendanceDate(record: Record<string, unknown>) {
  const value = Object.entries(record).find(([key, item]) =>
    /^(?!.*check.?in)(?!.*check.?out).*(?:date|attendance.?day)$/i.test(key) && item !== null && item !== "",
  )?.[1];
  if (value === undefined) return null;
  const text = String(value);
  const iso = text.match(/^(\d{4})[-/]([01]\d)[-/]([0-3]\d)/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dayFirst = text.match(/^([0-3]\d)[-/]([01]\d)[-/](\d{4})/);
  if (dayFirst) return `${dayFirst[3]}-${dayFirst[2]}-${dayFirst[1]}`;
  const dotNet = text.match(/\/Date\((\d+)/);
  const date = new Date(dotNet ? Number(dotNet[1]) : text);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

function checkInMinutes(record: Record<string, unknown>) {
  const entry = Object.entries(record).find(([key, value]) =>
    /check.?in|in.?time|time.?in|first.?in|punch.?in|arrival/i.test(key)
    && !/shift|schedule|scheduled|office|duty|roster|standard|expected/i.test(key)
    && value !== null && value !== "",
  );
  if (!entry) return null;
  const match = String(entry[1]).match(/(?:^|[T\s])(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const meridiem = match[3]?.toUpperCase();
  if (meridiem === "AM" && hour === 12) hour = 0;
  if (meridiem === "PM" && hour !== 12) hour += 12;
  return hour * 60 + Number(match[2]);
}

function attendanceDeductionAnalysis(records: Array<Record<string, unknown>>, lateTime: string) {
  const explicitDates: Array<{ date: string; days: number }> = [];
  let explicitDays = 0;
  records.forEach((record) => {
    const days = Object.entries(record).find(([key, value]) =>
      /pay.?cut.?days|deduct(?:ion)?.?days|unpaid.?days|salary.?cut.?days|penalty.?days/i.test(key)
      && value !== null && value !== "" && Number.isFinite(Number(value)),
    );
    let amount = days ? Number(days[1]) : 0;
    const flag = Object.entries(record).find(([key]) => /is.?pay.?cut|deduction.?applied|is.?salary.?cut|penalty.?applied/i.test(key));
    if (!days && flag && [true, 1, "1", "true", "yes"].includes(typeof flag[1] === "string" ? flag[1].toLowerCase() : flag[1] as true | 1)) amount = 1;
    if (amount > 0) {
      explicitDays += amount;
      const date = attendanceDate(record);
      if (date) explicitDates.push({ date, days: amount });
    }
  });
  const [lateHour, lateMinute] = lateTime.split(":").map(Number);
  const lateAfter = lateHour * 60 + lateMinute;
  const lateDates = [...new Set(records.flatMap((record) => {
    const date = attendanceDate(record);
    const minutes = checkInMinutes(record);
    return date && minutes !== null && minutes > lateAfter ? [date] : [];
  }))].sort();
  const latePenaltyGroups: string[][] = [];
  for (let index = 0; index + 2 < lateDates.length; index += 3) latePenaltyGroups.push(lateDates.slice(index, index + 3));
  const explicitDateSet = new Set(explicitDates.map((item) => item.date));
  const additionalLatePenaltyDays = latePenaltyGroups.filter((group) => !explicitDateSet.has(group[2])).length;
  return {
    recordsAvailable: records.length > 0,
    explicitDays,
    explicitDates,
    lateDates,
    latePenaltyGroups,
    latePenaltyDays: latePenaltyGroups.length,
    additionalLatePenaltyDays,
    totalDays: explicitDays + additionalLatePenaltyDays,
    lateTime,
  };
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
    const selectedPeriod = periods.find((period) => payrollPeriodId(period) === periodId.data);
    const periodDayInfo = payrollPeriodDays(selectedPeriod);
    const customGrossSalary = await readCustomGrossSalary(session.email, periodId.data).catch(() => null);
    const calculationGrossSalary = customGrossSalary ?? highestGrossSalary;
    const explicitTotalDeductions = selected.totalSource === "payslip" ? selected.totalDeductions : null;
    const perDaySalary = calculationGrossSalary !== null && calculationGrossSalary > 0
      ? calculationGrossSalary / periodDayInfo.days
      : null;
    const [attendanceRecords, lateTime] = await Promise.all([
      periodDayInfo.fromDate && periodDayInfo.toDate
        ? getAttendanceRange(session.token, periodDayInfo.fromDate, periodDayInfo.toDate).catch(() => [])
        : Promise.resolve([]),
      readLateTime(session.email).catch(() => "09:10"),
    ]);
    const attendanceAnalysis = attendanceDeductionAnalysis(attendanceRecords, lateTime);
    const attendanceDeductedDays = attendanceAnalysis.totalDays;
    const attendanceDeductionAmount = perDaySalary === null ? null : attendanceDeductedDays * perDaySalary;
    const payslipAttendanceItems = selected.deductions.filter((item) => ["absence", "late"].includes(item.key));
    const payslipAttendanceDeduction = payslipAttendanceItems.length > 0
      ? payslipAttendanceItems.reduce((sum, item) => sum + item.amount, 0)
      : null;
    const attendanceDeductionDifference = payslipAttendanceDeduction === null || attendanceDeductionAmount === null
      ? null
      : payslipAttendanceDeduction - attendanceDeductionAmount;
    const attendanceMatchStatus = !attendanceAnalysis.recordsAvailable || attendanceDeductionDifference === null
      ? "unavailable"
      : Math.abs(attendanceDeductionDifference) <= 1
        ? "matched"
        : "difference";
    return NextResponse.json({
      ok: true,
      ...selected,
      periodGrossSalary: selected.grossSalary,
      grossSalary: highestGrossSalary,
      highestGrossSalary,
      customGrossSalary,
      calculationGrossSalary,
      totalDeductions: selected.totalDeductions,
      explicitTotalDeductions,
      payslipTotalDeductions: selected.totalDeductions,
      totalSource: selected.totalSource,
      scannedPeriodCount: allPeriodIds.length,
      grossPeriodCount: grossSalaries.length,
      payrollPeriodDays: periodDayInfo.days,
      payrollDaySource: periodDayInfo.source,
      periodFromDate: periodDayInfo.fromDate,
      periodToDate: periodDayInfo.toDate,
      perDaySalary,
      attendanceDeductedDays,
      attendanceDeductionAmount,
      attendanceDeductionDifference,
      payslipAttendanceDeduction,
      attendanceMatchStatus,
      attendanceAnalysis,
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return NextResponse.json({ ok: false, message: error instanceof Error ? error.message : "Unable to calculate deductions." }, { status: 502 });
  }
}
