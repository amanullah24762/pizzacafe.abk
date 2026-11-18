import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkIn, getAttendanceLocations, getAttendanceRange } from "@/lib/quickcheck";
import { readSession, validCsrf, writeSession } from "@/lib/session";
import { clientKey, hasSameOrigin, rateLimit } from "@/lib/security";
import { jsonError } from "@/lib/api-response";

const schema = z.object({ locationId: z.string().min(1).max(128), checkType: z.enum(["0", "1"]) });

function hasEntry(record: Record<string, unknown>, pattern: RegExp) {
  return Object.entries(record).some(([key, value]) => pattern.test(key) && !/shift|schedule|scheduled|office|duty|roster|standard|expected|flag|status|count/i.test(key) && value !== undefined && value !== null && value !== "" && value !== false && value !== 0);
}

function falseValue(value: unknown) { return value === false || value === 0 || value === "0" || String(value).trim().toLowerCase() === "false"; }
function futureClockTime(value: unknown) {
  const clock = String(value).match(/(?:^|[T\s])(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i);
  if (!clock) return false;
  let hour = Number(clock[1]); const minute = Number(clock[2]); const meridiem = clock[3]?.toUpperCase();
  if (meridiem === "AM" && hour === 12) hour = 0;
  if (meridiem === "PM" && hour !== 12) hour += 12;
  const now = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Karachi", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
  const nowMinutes = Number(now.find((part) => part.type === "hour")?.value) * 60 + Number(now.find((part) => part.type === "minute")?.value);
  return hour * 60 + minute > nowMinutes + 2;
}
function hasActualCheckout(record: Record<string, unknown>) {
  const flag = Object.entries(record).find(([key]) => /^(?:is|has).*(?:check.?out|punch.?out)|(?:check.?out|punch.?out).*(?:marked|flag)$/i.test(key));
  if (flag && falseValue(flag[1])) return false;
  const candidate = Object.entries(record).find(([key, value]) => /check.?out|out.?time|time.?out|last.?out|punch.?out|departure/i.test(key) && !/shift|schedule|scheduled|office|duty|roster|standard|expected|flag|status|count/i.test(key) && value !== undefined && value !== null && value !== "");
  if (!candidate || futureClockTime(candidate[1])) return false;
  const scheduled = Object.entries(record).find(([key, value]) => /(?:shift|schedule|office|duty|roster|standard|expected).*(?:out|end)|(?:out|end).*(?:shift|schedule|office|duty|roster|standard|expected)/i.test(key) && value !== undefined && value !== null && value !== "");
  return !scheduled || String(candidate[1]).trim() !== String(scheduled[1]).trim();
}

function dateValue(record: Record<string, unknown>) {
  const entry = Object.entries(record).find(([key, value]) => /^(?!.*check.?in)(?!.*check.?out).*(?:date|attendance.?day)$/i.test(key) && value !== undefined && value !== null);
  if (!entry) return "";
  const value = String(entry[1]);
  const iso = value.match(/^(\d{4})[-/]([01]?\d)[-/]([0-3]?\d)/);
  if (iso) return `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;
  const dayFirst = value.match(/^([0-3]?\d)[-/]([01]?\d)[-/](\d{4})/);
  if (dayFirst) return `${dayFirst[3]}-${dayFirst[2].padStart(2, "0")}-${dayFirst[1].padStart(2, "0")}`;
  const dotNet = value.match(/\/Date\((\d+)/);
  const parsed = new Date(dotNet ? Number(dotNet[1]) : value);
  return Number.isNaN(parsed.getTime()) ? "" : new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit" }).format(parsed);
}

function todayInPakistan() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export async function POST(request: NextRequest) {
  const session = await readSession();
  if (!session) return jsonError("Your session has expired. Please sign in again.", 401);
  if (!hasSameOrigin(request) || !validCsrf(session, request.headers.get("x-csrf-token"))) return jsonError("Invalid security token.", 403);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("Choose one of your assigned branches and an attendance action.", 400);
  const { locationId, checkType } = parsed.data;
  if (!rateLimit(`attendance:${session.email}:${clientKey(request)}`, 5, 60_000)) return jsonError("Too many attendance requests. Please wait.", 429);
  try {
    const today = todayInPakistan();
    const records = await getAttendanceRange(session.token, today, today);
    const todaysRecords = records.filter((record) => dateValue(record) === today);
    const hasCheckedIn = todaysRecords.some((record) => hasEntry(record, /check.?in|in.?time|time.?in|first.?in|punch.?in|arrival/i));
    const hasCheckedOut = todaysRecords.some(hasActualCheckout);
    const todaysSessionState = session.attendanceDate === today ? session.attendanceState : "not_checked_in";
    if (checkType === "0" && (hasCheckedIn || todaysSessionState === "checked_in" || todaysSessionState === "checked_out")) return jsonError("Today’s check-in is already recorded.", 409);
    if (checkType === "1" && (hasCheckedOut || todaysSessionState === "checked_out" || (!hasCheckedIn && todaysSessionState !== "checked_in"))) return jsonError(hasCheckedOut || todaysSessionState === "checked_out" ? "Today’s check-out is already recorded." : "No check-in was found for today.", 409);
    const configuration = await getAttendanceLocations(session.token);
    if (!configuration.mobileAttendanceAllowed) return jsonError("Mobile attendance is disabled for this employee.", 403);
    const location = configuration.locations.find((item) => item.id === locationId);
    if (!location) return jsonError("This attendance location is not assigned to your employee account.", 400);
    const result = await checkIn(session.token, location.latitude, location.longitude, checkType);
    if (!result.ok) return jsonError(result.message || "QuickCheck did not confirm this attendance action.", 409);
    const now = new Date().toISOString();
    const attendanceState = checkType === "0" ? "checked_in" : "checked_out";
    const checkedInAt = checkType === "0" ? now : session.checkedInAt;
    const checkedOutAt = checkType === "1" ? now : undefined;
    await writeSession({ ...session, attendanceState, attendanceDate: today, checkedInAt, checkedOutAt });
    return NextResponse.json({ ok: true, message: result.message || (checkType === "0" ? "Check-in confirmed." : "Check-out confirmed."), attendance: { state: attendanceState, date: today, checkedInAt: checkedInAt ?? null, checkedOutAt: checkedOutAt ?? null } });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to contact QuickCheck. Please try again.", 502);
  }
}
