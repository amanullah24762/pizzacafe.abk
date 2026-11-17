import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAttendanceRange } from "@/lib/quickcheck";
import { readSession } from "@/lib/session";

const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

function fieldValue(record: Record<string, unknown>, expression: RegExp) {
  const entry = Object.entries(record)
    .filter(([key, value]) => expression.test(key) && value !== undefined && value !== null && value !== "" && typeof value !== "boolean" && !/flag|status|count/i.test(key))
    .sort(([left], [right]) => Number(/time/i.test(right)) - Number(/time/i.test(left)))[0];
  return entry ? String(entry[1]) : null;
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
  const checkInTime = fieldValue(record, /check.?in|in.?time|time.?in|first.?in|punch.?in|arrival/i);
  const checkOutTime = fieldValue(record, /check.?out|out.?time|time.?out|last.?out|punch.?out|departure/i);
  return { ...record, attendanceDate: dateKey(attendanceDate), checkInTime, checkOutTime };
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
  const [year, month] = parsedMonth.data.split("-").map(Number);
  const fromDate = `${year}-${String(month).padStart(2, "0")}-01`;
  const toDate = `${year}-${String(month).padStart(2, "0")}-${String(new Date(year, month, 0).getDate()).padStart(2, "0")}`;
  try {
    const records = (await getAttendanceRange(session.token, fromDate, toDate)).map(normalizeRecord);
    const todayKey = todayInPakistan();
    const todayRecords = records.filter((record) => record.attendanceDate?.slice(0, 10) === todayKey);
    const today = {
      date: todayKey,
      checkInTime: todayRecords.map((record) => record.checkInTime).find(Boolean) ?? null,
      checkOutTime: todayRecords.map((record) => record.checkOutTime).find(Boolean) ?? null,
    };
    return NextResponse.json({ ok: true, fromDate, toDate, records, today });
  } catch (error) {
    return NextResponse.json({ ok: false, message: error instanceof Error ? error.message : "Unable to load attendance history." }, { status: 502 });
  }
}
