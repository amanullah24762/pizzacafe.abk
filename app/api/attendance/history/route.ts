import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAttendanceRange } from "@/lib/quickcheck";
import { readSession } from "@/lib/session";

const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const cycleSchema = z.enum(["calendar", "payroll"]);

function dateString(year: number, monthIndex: number, day: number) {
  const date = new Date(year, monthIndex, day);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function fieldValue(record: Record<string, unknown>, expression: RegExp, exclude?: RegExp) {
  const entry = Object.entries(record)
    .filter(([key, value]) => expression.test(key) && !exclude?.test(key) && value !== undefined && value !== null && value !== "" && typeof value !== "boolean" && !/flag|status|count/i.test(key))
    .sort(([left], [right]) => Number(/time/i.test(right)) - Number(/time/i.test(left)))[0];
  return entry ? String(entry[1]) : null;
}

function falseValue(value: unknown) { return value === false || value === 0 || value === "0" || String(value).trim().toLowerCase() === "false"; }
function futureTimeForToday(value: string, attendanceDate: string | null) {
  if (!attendanceDate || attendanceDate !== todayInPakistan()) return false;
  const clock = value.match(/(?:^|[T\s])(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i);
  if (!clock) return false;
  let hour = Number(clock[1]); const minute = Number(clock[2]); const meridiem = clock[3]?.toUpperCase();
  if (meridiem === "AM" && hour === 12) hour = 0;
  if (meridiem === "PM" && hour !== 12) hour += 12;
  const nowParts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Karachi", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
  const nowMinutes = Number(nowParts.find((part) => part.type === "hour")?.value) * 60 + Number(nowParts.find((part) => part.type === "minute")?.value);
  return hour * 60 + minute > nowMinutes + 2;
}

function dateKey(value: string | null) {
  if (!value) return null;
  const iso = value.match(/^(\d{4})[-/]([01]\d)[-/]([0-3]\d)/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dayFirst = value.match(/^([0-3]\d)[-/]([01]\d)[-/](\d{4})/);
  if (dayFirst) return `${dayFirst[3]}-${dayFirst[2]}-${dayFirst[1]}`;
  const dotNet = value.match(/\/Date\((\d+)/);
  if (dotNet) return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(Number(dotNet[1])));
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value.slice(0, 10) : new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit" }).format(parsed);
}

function normalizeRecord(record: Record<string, unknown>) {
  const attendanceDate = fieldValue(record, /^(?!.*check.?in)(?!.*check.?out).*(?:date|attendance.?day)$/i);
  const normalizedDate = dateKey(attendanceDate);
  const excludedScheduleFields = /shift|schedule|scheduled|office|duty|roster|standard|expected/i;
  const checkInCandidate = fieldValue(record, /check.?in|in.?time|time.?in|first.?in|punch.?in|arrival/i, excludedScheduleFields);
  const scheduledCheckIn = fieldValue(record, /(?:shift|schedule|office|duty|roster|standard|expected).*(?:in|start)|(?:in|start).*(?:shift|schedule|office|duty|roster|standard|expected)/i);
  const checkInFlag = Object.entries(record).find(([key]) => /^(?:is|has).*(?:check.?in|punch.?in)|(?:check.?in|punch.?in).*(?:marked|flag)$/i.test(key));
  const checkInTime = !checkInCandidate
    || (checkInFlag && falseValue(checkInFlag[1]))
    || (scheduledCheckIn && checkInCandidate.trim() === scheduledCheckIn.trim())
    || futureTimeForToday(checkInCandidate, normalizedDate)
    ? null
    : checkInCandidate;
  const candidate = fieldValue(record, /check.?out|out.?time|time.?out|last.?out|punch.?out|departure/i, excludedScheduleFields);
  const scheduled = fieldValue(record, /(?:shift|schedule|office|duty|roster|standard|expected).*(?:out|end)|(?:out|end).*(?:shift|schedule|office|duty|roster|standard|expected)/i);
  const checkoutFlag = Object.entries(record).find(([key]) => /^(?:is|has).*(?:check.?out|punch.?out)|(?:check.?out|punch.?out).*(?:marked|flag)$/i.test(key));
  const checkOutTime = !candidate || (checkoutFlag && falseValue(checkoutFlag[1])) || (scheduled && candidate.trim() === scheduled.trim()) || futureTimeForToday(candidate, normalizedDate) ? null : candidate;
  return { ...record, attendanceDate: normalizedDate, checkInTime, checkOutTime };
}

function todayInPakistan() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export async function GET(request: NextRequest) {
  const session = await readSession();
  if (!session) return NextResponse.json({ ok: false, message: "Session expired." }, { status: 401 });
  const current = new Date();
  const monthValue = request.nextUrl.searchParams.get("month") ?? `${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, "0")}`;
  const parsedMonth = monthSchema.safeParse(monthValue);
  if (!parsedMonth.success) return NextResponse.json({ ok: false, message: "Choose a valid attendance month." }, { status: 400 });
  const parsedCycle = cycleSchema.safeParse(request.nextUrl.searchParams.get("cycle") ?? "calendar");
  if (!parsedCycle.success) return NextResponse.json({ ok: false, message: "Choose a valid attendance cycle." }, { status: 400 });
  const [year, month] = parsedMonth.data.split("-").map(Number);
  const isPayrollCycle = parsedCycle.data === "payroll";
  const fromDate = isPayrollCycle
    ? dateString(year, month - 2, 25)
    : `${year}-${String(month).padStart(2, "0")}-01`;
  const toDate = isPayrollCycle
    ? dateString(year, month - 1, 25)
    : `${year}-${String(month).padStart(2, "0")}-${String(new Date(year, month, 0).getDate()).padStart(2, "0")}`;
  try {
    const todayKey = todayInPakistan();
    const records = (await getAttendanceRange(session.token, fromDate, toDate))
      .map(normalizeRecord)
      .filter((record) => record.attendanceDate && record.attendanceDate <= todayKey);
    const todayRecords = records.filter((record) => record.attendanceDate?.slice(0, 10) === todayKey);
    const today = {
      date: todayKey,
      checkInTime: todayRecords.map((record) => record.checkInTime).find(Boolean) ?? null,
      checkOutTime: todayRecords.map((record) => record.checkOutTime).find(Boolean) ?? null,
    };
    return NextResponse.json({ ok: true, cycle: parsedCycle.data, fromDate, toDate, records, today });
  } catch (error) {
    return NextResponse.json({ ok: false, message: error instanceof Error ? error.message : "Unable to load attendance history." }, { status: 502 });
  }
}
