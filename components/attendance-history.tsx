"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { readJsonResponse } from "@/lib/client-response";
import { ArrowRight, CalendarDays, ChevronLeft, ChevronRight, Loader2, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type AttendanceRecord = Record<string, unknown>;
function currentMonth() { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`; }
function truthy(value: unknown) { return value === true || value === 1 || value === "1" || String(value).toLowerCase() === "true"; }
function text(value: unknown) { return value === undefined || value === null || value === "" ? "—" : typeof value === "object" ? JSON.stringify(value) : String(value); }
function matchEntry(record: AttendanceRecord, expression: RegExp) { return Object.entries(record).find(([key, value]) => expression.test(key) && value !== undefined && value !== null && value !== ""); }
function valueFor(record: AttendanceRecord, expression: RegExp) { const entry = matchEntry(record, expression); return entry ? text(entry[1]) : "—"; }
function timeFor(record: AttendanceRecord, expression: RegExp) {
  const normalizedKey = /out/i.test(expression.source) ? "checkOutTime" : "checkInTime";
  if (Object.prototype.hasOwnProperty.call(record, normalizedKey)) return text(record[normalizedKey]);
  const entry = Object.entries(record)
    .filter(([key, value]) => expression.test(key) && !/shift|schedule|scheduled|office|duty|roster|standard|expected/i.test(key) && value !== undefined && value !== null && value !== "" && typeof value !== "boolean" && !/flag|status|count/i.test(key))
    .sort(([a], [b]) => Number(/time/i.test(b)) - Number(/time/i.test(a)))[0];
  return entry ? text(entry[1]) : "—";
}
const dateField = /^(?!.*check.?in)(?!.*check.?out).*(?:date|attendance.?day)$/i;
function recordDate(record: AttendanceRecord) { return valueFor(record, dateField).slice(0, 10); }
const checkInField = /check.?in|in.?time|arrival/i;
const checkOutField = /check.?out|out.?time|departure/i;
const LATE_AFTER_MINUTES = 9 * 60 + 10;
function localDateKey(date: Date) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; }
function isPresent(record: AttendanceRecord) {
  if (isAbsent(record)) return false;
  const status = valueFor(record, /status/i).toLowerCase();
  const flag = matchEntry(record, /is.?present|present.?flag/i);
  return status.includes("present") || Boolean(flag && truthy(flag[1])) || valueFor(record, /check.?in(?:time)?$|in.?time$|arrival/i) !== "—";
}
function isAbsent(record: AttendanceRecord) {
  const statuses = Object.entries(record)
    .filter(([key, value]) => /status|attendance.?type|day.?type/i.test(key) && value !== undefined && value !== null)
    .map(([, value]) => String(value).trim().toLowerCase());
  if (statuses.some((status) => /holiday|weekly.?off|weekend|rest.?day|approved.?leave|on.?leave|paid.?leave|unpaid.?leave/.test(status))) return false;
  const explicitlyAbsent = statuses.some((status) =>
    !/not.?absent|present/.test(status) && /^(?:absent|a|absent\s*[-–:].+)$/.test(status),
  );
  const flag = Object.entries(record).find(([key]) => /^(?:is.?absent|absent.?flag)$/i.test(key));
  return explicitlyAbsent || Boolean(flag && truthy(flag[1]));
}
function timeInMinutes(value: string) {
  const normalized = value.trim();
  const clock = normalized.match(/(?:^|\s)(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?(?:\s|$)/i);
  if (clock) {
    let hour = Number(clock[1]);
    const minute = Number(clock[2]);
    const meridiem = clock[3]?.toUpperCase();
    if (meridiem === "AM" && hour === 12) hour = 0;
    if (meridiem === "PM" && hour !== 12) hour += 12;
    if (hour <= 23 && minute <= 59) return hour * 60 + minute;
  }
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Karachi", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(parsed);
  const hour = Number(parts.find((part) => part.type === "hour")?.value);
  const minute = Number(parts.find((part) => part.type === "minute")?.value);
  return Number.isFinite(hour) && Number.isFinite(minute) ? hour * 60 + minute : null;
}
function isLate(record: AttendanceRecord) {
  const checkIn = timeFor(record, checkInField);
  const minutes = checkIn === "—" ? null : timeInMinutes(checkIn);
  return minutes !== null && minutes > LATE_AFTER_MINUTES;
}
function isLateDay(records: AttendanceRecord[]) {
  const checkIns = records
    .map((record) => timeFor(record, checkInField))
    .filter((value) => value !== "—")
    .map(timeInMinutes)
    .filter((value): value is number => value !== null);
  return checkIns.length > 0 && Math.min(...checkIns) > LATE_AFTER_MINUTES;
}
function payCutDays(record: AttendanceRecord) {
  const days = matchEntry(record, /pay.?cut.?days|deduct(?:ion)?.?days|unpaid.?days|salary.?cut.?days|penalty.?days/i);
  if (days && Number.isFinite(Number(days[1]))) return Number(days[1]);
  const flag = matchEntry(record, /is.?pay.?cut|deduction.?applied|is.?salary.?cut|penalty.?applied/i);
  return flag && truthy(flag[1]) ? 1 : 0;
}
const deductionField = /pay.?cut|salary.?cut|deduct|unpaid|fine|penalty/i;
function attendanceStatus(record: AttendanceRecord) {
  const explicit = valueFor(record, /status/i);
  if (explicit !== "—") return explicit;
  if (isAbsent(record)) return "Absent";
  if (isLate(record)) return "Late";
  if (isPresent(record)) return "Present";
  return "—";
}
function title(key: string) { return key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " "); }

export function AttendanceHistory({ refreshKey = 0, summaryOnly = false }: { refreshKey?: number; summaryOnly?: boolean }) {
  const [month, setMonth] = useState("");
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 10;

  useEffect(() => {
    const refresh = () => setReload((value) => value + 1);
    window.addEventListener("quickcheck:attendance-updated", refresh);
    return () => window.removeEventListener("quickcheck:attendance-updated", refresh);
  }, []);

  useEffect(() => {
    let active = true;
    if (!month) { setMonth(currentMonth()); return () => { active = false; }; }
    setLoading(true); setError("");
    void fetch(`/api/attendance/history?month=${encodeURIComponent(month)}`, { cache: "no-store" })
      .then(async (response) => {
        const result = await readJsonResponse(response);
        if (!response.ok || !result.ok) throw new Error(result.message || "Unable to load attendance history.");
        return Array.isArray(result.records) ? result.records as AttendanceRecord[] : [];
      })
      .then((items) => { if (active) setRecords(items); })
      .catch((cause) => { if (active) { setRecords([]); setError(cause instanceof Error ? cause.message : "Unable to load attendance history."); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [month, refreshKey, reload]);

  const days = useMemo(() => {
    const grouped = new Map<string, AttendanceRecord[]>();
    records.forEach((record, index) => {
      const day = recordDate(record);
      const key = day === "—" ? `record-${index}` : day;
      grouped.set(key, [...(grouped.get(key) ?? []), record]);
    });
    return [...grouped.entries()].map(([day, items]) => ({ day, items }));
  }, [records]);
  const today = localDateKey(new Date());
  const countableDays = useMemo(() => days.filter(({ day }) => /^\d{4}-\d{2}-\d{2}$/.test(day) && day <= today), [days, today]);
  const stats = useMemo(() => ({
    present: countableDays.filter(({ items }) => items.some(isPresent)).length,
    absent: countableDays.filter(({ items }) => items.some(isAbsent) && !items.some(isPresent)).length,
    late: countableDays.filter(({ items }) => items.some(isPresent) && isLateDay(items)).length,
    payCut: records.reduce((total, record) => total + payCutDays(record), 0),
  }), [countableDays, records]);
  const deductionDetails = useMemo(() => records.flatMap((record) =>
    Object.entries(record)
      .filter(([key, value]) => deductionField.test(key) && value !== undefined && value !== null && value !== "")
      .map(([field, value]) => ({ date: recordDate(record), field, value })),
  ), [records]);
  const todayRecords = records.filter((record) => recordDate(record) === today);
  const todayCheckIn = todayRecords.map((record) => timeFor(record, checkInField)).find((value) => value !== "—") ?? "—";
  const todayCheckOut = todayRecords.map((record) => timeFor(record, checkOutField)).find((value) => value !== "—") ?? "—";
  const known = [dateField, checkInField, checkOutField, /status/i];
  const extras = Array.from(new Set(records.flatMap((record) => Object.keys(record).filter((key) => !known.some((pattern) => pattern.test(key))))));
  const monthLabel = month ? new Date(`${month}-01T12:00:00`).toLocaleDateString(undefined, { month: "long", year: "numeric" }) : "current month";
  const pageCount = Math.max(1, Math.ceil(records.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pagedRecords = records.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  if (summaryOnly) return <Card className="min-w-0 overflow-hidden rounded-2xl shadow-sm sm:rounded-3xl">
    <CardHeader><CardDescription>{monthLabel} overview</CardDescription><CardTitle className="flex items-center gap-2"><CalendarDays className="h-5 w-5 text-primary" />Attendance summary</CardTitle></CardHeader>
    <CardContent className="space-y-4">
      {loading ? <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading attendance summary…</div> : error ? <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div> : <>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Summary label="Present days" value={stats.present} tone="text-emerald-700" /><Summary label="Absent days" value={stats.absent} tone="text-red-700" /><Summary label="Late days" value={stats.late} tone="text-amber-700" /><Summary label="Pay-cut days (explicit API data)" value={stats.payCut} tone="text-slate-700" /></div>
        <div className="grid gap-3 sm:grid-cols-2"><div className="rounded-2xl border bg-card p-4"><p className="text-xs font-medium text-muted-foreground">Today’s check-in</p><p className="mt-2 text-xl font-bold tabular-nums text-emerald-700">{todayCheckIn}</p></div><div className="rounded-2xl border bg-card p-4"><p className="text-xs font-medium text-muted-foreground">Today’s check-out</p><p className="mt-2 text-xl font-bold tabular-nums text-primary">{todayCheckOut}</p></div></div>
      </>}
      <Button asChild variant="outline"><Link href="/attendance">View attendance history<ArrowRight className="h-4 w-4" /></Link></Button>
    </CardContent>
  </Card>;

  return <Card className="min-w-0 overflow-hidden rounded-2xl shadow-sm sm:rounded-3xl">
    <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4 border-b bg-muted/20">
      <div><CardDescription>Attendance summary and daily records</CardDescription><CardTitle className="mt-1 flex items-center gap-2"><CalendarDays className="h-5 w-5 text-primary" />Attendance history</CardTitle></div>
      <div className="flex w-full items-center gap-2 sm:w-auto"><label className="min-w-0 flex-1 sm:flex-none"><span className="sr-only">Select attendance month</span><input type="month" value={month} max={currentMonth()} onChange={(event) => { setPage(1); setMonth(event.target.value); }} className="h-10 w-full min-w-0 rounded-xl border bg-background px-3 sm:w-auto" /></label><Button type="button" variant="outline" size="sm" className="shrink-0" disabled={loading} onClick={() => setReload((value) => value + 1)} aria-label="Refresh attendance history">{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}</Button></div>
    </CardHeader>
    <CardContent className="space-y-5 p-5 sm:p-6">
      {loading ? <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading {monthLabel} attendance…</div> : error ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"><span>{error}</span><Button type="button" variant="outline" size="sm" onClick={() => setReload((value) => value + 1)}>Retry</Button></div> : <>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Summary label="Present days" value={stats.present} tone="text-emerald-700" />
          <Summary label="Absent days" value={stats.absent} tone="text-red-700" />
          <Summary label="Late days" value={stats.late} tone="text-amber-700" />
          <Summary label="Pay-cut days (explicit API data)" value={stats.payCut} tone="text-slate-700" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="min-w-0 rounded-2xl border bg-card p-4 shadow-sm"><p className="text-xs font-medium text-muted-foreground">Today’s check-in time</p><p className="mt-2 break-words text-xl font-bold tabular-nums text-emerald-700 sm:text-2xl">{todayCheckIn}</p></div>
          <div className="min-w-0 rounded-2xl border bg-card p-4 shadow-sm"><p className="text-xs font-medium text-muted-foreground">Today’s check-out time</p><p className="mt-2 break-words text-xl font-bold tabular-nums text-primary sm:text-2xl">{todayCheckOut}</p></div>
        </div>
        <p className="text-xs text-muted-foreground">Office hours are 9:10 AM–7:00 PM. Future dates, holidays, weekly offs, weekends, rest days, and approved leave are excluded from absent totals. “Not absent” is never counted as absent. A present day is counted late only when its earliest check-in is after 9:10 AM. Totals count unique attendance dates, not duplicate rows. Days missing from the attendance service response are not inferred.</p>
        <section className="rounded-2xl border bg-muted/10 p-4 sm:p-5"><div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-semibold">Pay-cut and deduction API data</h3><p className="mt-1 text-xs text-muted-foreground">Exact deduction-related fields returned by the attendance service for the selected month.</p></div><Badge>{deductionDetails.length} field{deductionDetails.length === 1 ? "" : "s"}</Badge></div>{deductionDetails.length === 0 ? <p className="mt-4 rounded-xl border border-dashed p-4 text-sm text-muted-foreground">The attendance service returned no explicit pay-cut, deduction, unpaid, fine, or penalty fields for {monthLabel}. A zero summary is therefore not a payroll confirmation.</p> : <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead><tr className="border-b text-xs uppercase tracking-wide text-muted-foreground"><th className="px-3 py-2 font-semibold">Date</th><th className="px-3 py-2 font-semibold">API field</th><th className="px-3 py-2 font-semibold">API value</th></tr></thead><tbody>{deductionDetails.map((detail, index) => <tr key={`${detail.date}-${detail.field}-${index}`} className="border-b last:border-0"><td className="whitespace-nowrap px-3 py-3">{detail.date}</td><td className="px-3 py-3 font-medium">{title(detail.field)}</td><td className="px-3 py-3">{text(detail.value)}</td></tr>)}</tbody></table></div>}</section>
        {records.length === 0 ? <div className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">No attendance records found for {monthLabel}.</div> : <><div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead><tr className="border-b text-xs uppercase tracking-wide text-muted-foreground"><th className="px-4 py-3 font-semibold">Date</th><th className="px-4 py-3 font-semibold">Check in</th><th className="px-4 py-3 font-semibold">Check out</th><th className="px-4 py-3 font-semibold">Status</th>{extras.map((key) => <th key={key} className="px-4 py-3 font-semibold">{title(key)}</th>)}</tr></thead><tbody>{pagedRecords.map((record, index) => <tr key={String(record.Id ?? record.id ?? (currentPage - 1) * pageSize + index)} className="border-b last:border-0 hover:bg-muted/30"><td className="whitespace-nowrap px-4 py-3">{valueFor(record, known[0])}</td><td className="whitespace-nowrap px-4 py-3">{timeFor(record, checkInField)}</td><td className="whitespace-nowrap px-4 py-3">{timeFor(record, checkOutField)}</td><td className="whitespace-nowrap px-4 py-3"><Badge>{attendanceStatus(record)}</Badge></td>{extras.map((key) => <td key={key} className="max-w-72 whitespace-nowrap px-4 py-3">{text(record[key])}</td>)}</tr>)}</tbody></table></div><div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4"><p className="text-sm text-muted-foreground">Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, records.length)} of {records.length} records</p><div className="flex items-center gap-2"><Button type="button" variant="outline" size="sm" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft className="h-4 w-4" />Previous</Button><span className="text-sm tabular-nums">Page {currentPage} of {pageCount}</span><Button type="button" variant="outline" size="sm" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>Next<ChevronRight className="h-4 w-4" /></Button></div></div></>}
      </>}
    </CardContent>
  </Card>;
}

function Summary({ label, value, tone }: { label: string; value: number; tone: string }) {
  return <div className="rounded-2xl border bg-card p-4"><p className="text-xs font-medium text-muted-foreground">{label}</p><p className={`mt-2 text-3xl font-bold tabular-nums ${tone}`}>{value}</p></div>;
}
