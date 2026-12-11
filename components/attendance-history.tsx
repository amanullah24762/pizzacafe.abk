"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { readJsonResponse } from "@/lib/client-response";
import { ArrowRight, CalendarDays, ChevronLeft, ChevronRight, Clock3, Loader2, RefreshCw, Save } from "lucide-react";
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
const DEFAULT_LATE_AFTER_MINUTES = 9 * 60 + 10;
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
  if (statuses.some((status) => /holiday|weekly.?off|weekend|rest.?day|day.?off|off.?day|approved.?leave|on.?leave|paid.?leave|unpaid.?leave/.test(status))) return false;
  const explicitlyAbsent = statuses.some((status) =>
    !/not.?absent|present/.test(status) && /^(?:absent|a|absent\s*[-–:].+)$/.test(status),
  );
  const flag = Object.entries(record).find(([key]) => /^(?:is.?absent|absent.?flag)$/i.test(key));
  return explicitlyAbsent || Boolean(flag && truthy(flag[1]));
}
function isDayOff(record: AttendanceRecord) {
  return Object.entries(record)
    .filter(([key, value]) => /status|attendance.?type|day.?type/i.test(key) && value !== undefined && value !== null)
    .some(([, value]) => /holiday|weekly.?off|weekend|rest.?day|day.?off|off.?day/i.test(String(value).trim().toLowerCase()));
}
function isLeave(record: AttendanceRecord) {
  return Object.entries(record)
    .filter(([key, value]) => /status|attendance.?type|day.?type|leave.?type/i.test(key) && value !== undefined && value !== null)
    .some(([, value]) => /approved.?leave|on.?leave|paid.?leave|unpaid.?leave|\bleave\b/i.test(String(value).trim().toLowerCase()));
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
function time12Hour(value: string) {
  if (value === "—") return value;
  const clock = value.match(/(?:^|[T\s])(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i) ?? value.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
  if (!clock) return value;
  let hour = Number(clock[1]);
  const minute = clock[2];
  const suppliedMeridiem = clock[3]?.toUpperCase();
  if (suppliedMeridiem) return `${hour}:${minute} ${suppliedMeridiem}`;
  const meridiem = hour >= 12 ? "PM" : "AM";
  hour %= 12;
  if (hour === 0) hour = 12;
  return `${hour}:${minute} ${meridiem}`;
}
function workedTime(record: AttendanceRecord) {
  const checkIn = timeFor(record, checkInField);
  const checkOut = timeFor(record, checkOutField);
  const start = checkIn === "—" ? null : timeInMinutes(checkIn);
  const end = checkOut === "—" ? null : timeInMinutes(checkOut);
  if (start === null || end === null) return "—";
  const minutes = end >= start ? end - start : (24 * 60 - start) + end;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}
function isLate(record: AttendanceRecord, lateAfterMinutes = DEFAULT_LATE_AFTER_MINUTES) {
  const checkIn = timeFor(record, checkInField);
  const minutes = checkIn === "—" ? null : timeInMinutes(checkIn);
  return minutes !== null && minutes > lateAfterMinutes;
}
function isLateDay(records: AttendanceRecord[], lateAfterMinutes = DEFAULT_LATE_AFTER_MINUTES) {
  const checkIns = records
    .map((record) => timeFor(record, checkInField))
    .filter((value) => value !== "—")
    .map(timeInMinutes)
    .filter((value): value is number => value !== null);
  return checkIns.length > 0 && Math.min(...checkIns) > lateAfterMinutes;
}
function payCutDays(record: AttendanceRecord) {
  const days = matchEntry(record, /pay.?cut.?days|deduct(?:ion)?.?days|unpaid.?days|salary.?cut.?days|penalty.?days/i);
  if (days && Number.isFinite(Number(days[1]))) return Number(days[1]);
  const flag = matchEntry(record, /is.?pay.?cut|deduction.?applied|is.?salary.?cut|penalty.?applied/i);
  return flag && truthy(flag[1]) ? 1 : 0;
}
const deductionField = /pay.?cut|salary.?cut|deduct|unpaid|fine|penalty/i;
function attendanceStatus(record: AttendanceRecord, lateAfterMinutes = DEFAULT_LATE_AFTER_MINUTES) {
  const explicit = valueFor(record, /status/i);
  if (isDayOff(record)) return explicit === "—" ? "Day Off" : explicit;
  if (isLeave(record)) return explicit === "—" ? "Leave" : explicit;
  if (isAbsent(record)) return "Absent";
  if (isLate(record, lateAfterMinutes)) return "Late";
  if (isPresent(record)) return "Present";
  if (explicit !== "—") return explicit;
  return "—";
}
type AttendanceFilter = "all" | "present" | "late" | "absent" | "dayOff" | "leave";
function matchesFilter(record: AttendanceRecord, filter: AttendanceFilter, lateAfterMinutes = DEFAULT_LATE_AFTER_MINUTES) {
  if (filter === "all") return true;
  if (filter === "dayOff") return isDayOff(record);
  if (filter === "leave") return isLeave(record);
  if (filter === "absent") return isAbsent(record);
  if (filter === "late") return isPresent(record) && isLate(record, lateAfterMinutes);
  return !isAbsent(record);
}
function statusClasses(record: AttendanceRecord, lateAfterMinutes = DEFAULT_LATE_AFTER_MINUTES) {
  if (isDayOff(record)) return { badge: "attendance-badge-day-off", row: "attendance-row-day-off" };
  if (isLeave(record)) return { badge: "attendance-badge-leave", row: "attendance-row-leave" };
  if (isAbsent(record)) return { badge: "attendance-badge-absent", row: "attendance-row-absent" };
  if (isLate(record, lateAfterMinutes)) return { badge: "attendance-badge-late", row: "attendance-row-late" };
  if (isPresent(record)) return { badge: "attendance-badge-present", row: "attendance-row-present" };
  return { badge: "", row: "hover:bg-muted/30" };
}
function title(key: string) { return key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " "); }

export function AttendanceHistory({ refreshKey = 0, summaryOnly = false, csrf }: { refreshKey?: number; summaryOnly?: boolean; csrf?: string }) {
  const [month, setMonth] = useState("");
  const [cycle, setCycle] = useState<"calendar" | "payroll">("calendar");
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState<AttendanceFilter>("all");
  const [pageSize, setPageSize] = useState(10);
  const [locationNames, setLocationNames] = useState<Record<string, string>>({});
  const [lateTime, setLateTime] = useState("09:10");
  const [savedLateTime, setSavedLateTime] = useState("09:10");
  const [savingLateTime, setSavingLateTime] = useState(false);
  const [lateTimeMessage, setLateTimeMessage] = useState("");
  const lateAfterMinutes = useMemo(() => {
    const [hour, minute] = lateTime.split(":").map(Number);
    return Number.isFinite(hour) && Number.isFinite(minute) ? hour * 60 + minute : DEFAULT_LATE_AFTER_MINUTES;
  }, [lateTime]);

  useEffect(() => {
    const refresh = () => setReload((value) => value + 1);
    window.addEventListener("quickcheck:attendance-updated", refresh);
    return () => window.removeEventListener("quickcheck:attendance-updated", refresh);
  }, []);

  useEffect(() => {
    let active = true;
    void fetch("/api/attendance/settings", { cache: "no-store" })
      .then(async (response) => {
        const result = await readJsonResponse(response);
        if (!response.ok || !result.ok || typeof result.lateTime !== "string") throw new Error("Unable to load late time.");
        return result.lateTime;
      })
      .then((value) => { if (active) { setLateTime(value); setSavedLateTime(value); } })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    void fetch("/api/attendance/locations", { cache: "no-store" })
      .then(async (response) => {
        const result = await readJsonResponse(response);
        if (!response.ok || !result.ok || !Array.isArray(result.locations)) return [];
        return result.locations as Array<{ id?: unknown; name?: unknown }>;
      })
      .then((locations) => {
        if (!active) return;
        setLocationNames(Object.fromEntries(locations.flatMap((location) =>
          location.id !== undefined && location.name !== undefined ? [[String(location.id), String(location.name)]] : [],
        )));
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    if (!month) { setMonth(currentMonth()); return () => { active = false; }; }
    setLoading(true); setError("");
    const query = new URLSearchParams({ month, cycle: summaryOnly ? "calendar" : cycle });
    void fetch(`/api/attendance/history?${query}`, { cache: "no-store" })
      .then(async (response) => {
        const result = await readJsonResponse(response);
        if (!response.ok || !result.ok) throw new Error(result.message || "Unable to load attendance history.");
        return Array.isArray(result.records) ? result.records as AttendanceRecord[] : [];
      })
      .then((items) => { if (active) setRecords(items); })
      .catch((cause) => { if (active) { setRecords([]); setError(cause instanceof Error ? cause.message : "Unable to load attendance history."); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [month, cycle, refreshKey, reload, summaryOnly]);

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
  const stats = useMemo(() => {
    const absent = countableDays.filter(({ items }) => items.some(isAbsent) && !items.some(isPresent)).length;
    return {
      total: countableDays.length,
      present: countableDays.length - absent,
      absent,
      late: countableDays.filter(({ items }) => items.some(isPresent) && isLateDay(items, lateAfterMinutes)).length,
      dayOff: countableDays.filter(({ items }) => items.some(isDayOff)).length,
      payCut: records.reduce((total, record) => total + payCutDays(record), 0),
    };
  }, [countableDays, records, lateAfterMinutes]);
  const deductionDetails = useMemo(() => records.flatMap((record) =>
    Object.entries(record)
      .filter(([key, value]) => deductionField.test(key) && value !== undefined && value !== null && value !== "")
      .map(([field, value]) => ({ date: recordDate(record), field, value })),
  ), [records]);
  const todayRecords = records.filter((record) => recordDate(record) === today);
  const todayCheckIn = time12Hour(todayRecords.map((record) => timeFor(record, checkInField)).find((value) => value !== "—") ?? "—");
  const todayCheckOut = time12Hour(todayRecords.map((record) => timeFor(record, checkOutField)).find((value) => value !== "—") ?? "—");
  const known = [dateField, checkInField, checkOutField, /status/i, /employee.?office.?id/i, /(?:office|branch|location).?name/i, /job.?title.?working.?hours|working.?hours|worked.?hours/i, /^employee.?id$/i, /employee.?name/i, /job.?title.?name|designation/i];
  const extras = Array.from(new Set(records.flatMap((record) => Object.keys(record).filter((key) => !known.some((pattern) => pattern.test(key))))));
  const officeFor = (record: AttendanceRecord) => {
    const officeId = valueFor(record, /employee.?office.?id|office.?id|branch.?id|location.?id/i);
    const recordName = valueFor(record, /office.?name|branch.?name|location.?name|attendance.?location/i);
    const locationName = recordName !== "—" ? recordName : officeId !== "—" ? locationNames[officeId] : undefined;
    if (officeId === "—" && !locationName) return "—";
    return [officeId === "—" ? null : `ID ${officeId}`, locationName ?? "Name unavailable"].filter(Boolean).join(" · ");
  };
  const employeeFor = (record: AttendanceRecord) => {
    const name = valueFor(record, /employee.?name|full.?name/i);
    const id = valueFor(record, /^employee.?id$|employee.?code/i);
    if (name === "—" && id === "—") return "—";
    return [name === "—" ? null : name, id === "—" ? null : `ID ${id}`].filter(Boolean).join(" · ");
  };
  const jobTitleFor = (record: AttendanceRecord) => valueFor(record, /job.?title.?name|designation|position.?name/i);
  const monthLabel = month ? new Date(`${month}-01T12:00:00`).toLocaleDateString(undefined, { month: "long", year: "numeric" }) : "current month";
  const payrollRangeLabel = useMemo(() => {
    if (!month) return "current payroll cycle";
    const [year, selectedMonth] = month.split("-").map(Number);
    const start = new Date(year, selectedMonth - 2, 25);
    const end = new Date(year, selectedMonth - 1, 25);
    const format = (date: Date) => date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
    return `${format(start)} – ${format(end)}`;
  }, [month]);
  const selectedRangeLabel = cycle === "payroll" ? payrollRangeLabel : monthLabel;
  const filteredRecords = useMemo(() => records.filter((record) => matchesFilter(record, filter, lateAfterMinutes)), [records, filter, lateAfterMinutes]);
  const filterCounts = useMemo(() => ({
    all: records.length,
    present: records.filter((record) => matchesFilter(record, "present", lateAfterMinutes)).length,
    late: records.filter((record) => matchesFilter(record, "late", lateAfterMinutes)).length,
    absent: records.filter((record) => matchesFilter(record, "absent", lateAfterMinutes)).length,
    dayOff: records.filter((record) => matchesFilter(record, "dayOff", lateAfterMinutes)).length,
    leave: records.filter((record) => matchesFilter(record, "leave", lateAfterMinutes)).length,
  }), [records, lateAfterMinutes]);
  const effectivePageSize = pageSize === 0 ? Math.max(filteredRecords.length, 1) : pageSize;
  const pageCount = Math.max(1, Math.ceil(filteredRecords.length / effectivePageSize));
  const currentPage = Math.min(page, pageCount);
  const pagedRecords = filteredRecords.slice((currentPage - 1) * effectivePageSize, currentPage * effectivePageSize);
  const showCheckIn = records.some((record) => timeFor(record, checkInField) !== "—");
  const showCheckOut = records.some((record) => timeFor(record, checkOutField) !== "—");
  const showWorkingHours = records.some((record) => workedTime(record) !== "—");
  const showEmployee = records.some((record) => employeeFor(record) !== "—");
  const showJobTitle = records.some((record) => jobTitleFor(record) !== "—");
  const showOffice = records.some((record) => officeFor(record) !== "—");

  async function saveLateSetting() {
    if (!csrf || !/^([01]\d|2[0-3]):[0-5]\d$/.test(lateTime)) return;
    setSavingLateTime(true);
    setLateTimeMessage("");
    try {
      const response = await fetch("/api/attendance/settings", { method: "POST", headers: { "Content-Type": "application/json", "x-csrf-token": csrf }, body: JSON.stringify({ lateTime }) });
      const result = await readJsonResponse(response);
      if (!response.ok || !result.ok) throw new Error(result.message || "Unable to save late time.");
      setSavedLateTime(lateTime);
      setLateTimeMessage("Late time saved for your account.");
    } catch (cause) {
      setLateTimeMessage(cause instanceof Error ? cause.message : "Unable to save late time.");
    } finally {
      setSavingLateTime(false);
    }
  }

  if (summaryOnly) return <Card className="min-w-0 overflow-hidden rounded-2xl shadow-sm sm:rounded-3xl">
    <CardHeader><CardDescription>{monthLabel} overview</CardDescription><CardTitle className="flex items-center gap-2"><CalendarDays className="h-5 w-5 text-primary" />Attendance summary</CardTitle></CardHeader>
    <CardContent className="space-y-4">
      {loading ? <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading attendance summary…</div> : error ? <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div> : <>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6"><Summary label="Total recorded days" value={stats.total} tone="text-foreground" /><Summary label="Present days" value={stats.present} tone="text-emerald-700" /><Summary label="Absent days" value={stats.absent} tone="text-red-700" /><Summary label="Late days" value={stats.late} tone="text-amber-700" /><Summary label="Day off" value={stats.dayOff} tone="text-blue-700" /><Summary label="Pay-cut days" value={stats.payCut} tone="text-slate-700" /></div>
        {(todayCheckIn !== "—" || todayCheckOut !== "—") && <div className="grid gap-3 sm:grid-cols-2">{todayCheckIn !== "—" && <div className="rounded-2xl border bg-card p-4"><p className="text-xs font-medium text-muted-foreground">Today’s check-in</p><p className="mt-2 text-xl font-bold tabular-nums text-emerald-700">{todayCheckIn}</p></div>}{todayCheckOut !== "—" && <div className="rounded-2xl border bg-card p-4"><p className="text-xs font-medium text-muted-foreground">Today’s check-out</p><p className="mt-2 text-xl font-bold tabular-nums text-primary">{todayCheckOut}</p></div>}</div>}
      </>}
      <Button asChild variant="outline"><Link href="/attendance">View attendance history<ArrowRight className="h-4 w-4" /></Link></Button>
    </CardContent>
  </Card>;

  return <Card className="min-w-0 overflow-hidden rounded-2xl shadow-sm sm:rounded-3xl">
    <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4 border-b bg-muted/20">
      <div><CardDescription>{cycle === "payroll" ? `Payroll cycle · ${payrollRangeLabel}` : "Attendance summary and daily records"}</CardDescription><CardTitle className="mt-1 flex items-center gap-2"><CalendarDays className="h-5 w-5 text-primary" />{cycle === "payroll" ? "25-to-25 payroll attendance" : "Attendance history"}</CardTitle></div>
      <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto"><div className="flex rounded-xl border bg-background p-1"><Button type="button" variant={cycle === "calendar" ? "default" : "ghost"} size="sm" onClick={() => { setPage(1); setCycle("calendar"); }}>Monthly attendance</Button><Button type="button" variant={cycle === "payroll" ? "default" : "ghost"} size="sm" onClick={() => { setPage(1); setCycle("payroll"); }}>25-to-25 payroll</Button></div><label className="min-w-0 flex-1 sm:flex-none"><span className="sr-only">Select {cycle === "payroll" ? "payroll ending" : "attendance"} month</span><input type="month" value={month} max={currentMonth()} onChange={(event) => { setPage(1); setMonth(event.target.value); }} className="h-10 w-full min-w-0 rounded-xl border bg-background px-3 sm:w-auto" /></label><Button type="button" variant="outline" size="sm" className="shrink-0" disabled={loading} onClick={() => setReload((value) => value + 1)} aria-label="Refresh attendance history">{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}</Button></div>
    </CardHeader>
    <CardContent className="space-y-5 p-5 sm:p-6">
      {loading ? <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading {selectedRangeLabel} attendance…</div> : error ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"><span>{error}</span><Button type="button" variant="outline" size="sm" onClick={() => setReload((value) => value + 1)}>Retry</Button></div> : <>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
          <Summary label="Total recorded days" value={stats.total} tone="text-foreground" />
          <Summary label="Present days" value={stats.present} tone="text-emerald-700" />
          <Summary label="Absent days" value={stats.absent} tone="text-red-700" />
          <Summary label="Late days" value={stats.late} tone="text-amber-700" />
          <Summary label="Day off" value={stats.dayOff} tone="text-blue-700" />
          <Summary label="Pay-cut days" value={stats.payCut} tone="text-slate-700" />
        </div>
        <div className="flex flex-wrap gap-2 rounded-2xl border bg-muted/10 p-3" aria-label="Filter attendance records">
          {([
            ["all", "All", ""],
            ["present", "Present", "attendance-filter-present"],
            ["late", "Late", "attendance-filter-late"],
            ["absent", "Absent", "attendance-filter-absent"],
            ["dayOff", "Day Off", "attendance-filter-day-off"],
            ["leave", "Leave", "attendance-filter-leave"],
          ] as const).map(([value, label, color]) => <Button key={value} type="button" size="sm" variant={filter === value ? "default" : "outline"} className={filter === value ? "" : color} onClick={() => { setFilter(value); setPage(1); }}>{label} <span className="ml-1 tabular-nums opacity-75">{filterCounts[value]}</span></Button>)}
        </div>
        <section className="rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div><p className="flex items-center gap-2 font-semibold"><Clock3 className="h-4 w-4 text-amber-600" />Late attendance time</p><p className="mt-1 text-xs text-muted-foreground">This setting is saved separately for the currently logged-in account.</p></div>
            <div className="flex flex-wrap items-end gap-2"><label className="space-y-1"><span className="block text-xs font-medium text-muted-foreground">Late after</span><input type="time" value={lateTime} onChange={(event) => { setLateTime(event.target.value); setLateTimeMessage(""); setPage(1); }} className="h-10 rounded-xl border bg-background px-3 font-semibold tabular-nums" /></label><Button type="button" size="sm" className="h-10" disabled={!csrf || savingLateTime || lateTime === savedLateTime} onClick={() => void saveLateSetting()}>{savingLateTime ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Save time</Button></div>
          </div>
          {lateTimeMessage && <p className={`mt-3 rounded-lg border p-2.5 text-xs ${lateTimeMessage.startsWith("Late time saved") ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-red-200 bg-red-50 text-red-700"}`}>{lateTimeMessage}</p>}
        </section>
        {(todayCheckIn !== "—" || todayCheckOut !== "—") && <div className="grid gap-3 sm:grid-cols-2">
          {todayCheckIn !== "—" && <div className="min-w-0 rounded-2xl border bg-card p-4 shadow-sm"><p className="text-xs font-medium text-muted-foreground">Today’s check-in time</p><p className="mt-2 break-words text-xl font-bold tabular-nums text-emerald-700 sm:text-2xl">{todayCheckIn}</p></div>}
          {todayCheckOut !== "—" && <div className="min-w-0 rounded-2xl border bg-card p-4 shadow-sm"><p className="text-xs font-medium text-muted-foreground">Today’s check-out time</p><p className="mt-2 break-words text-xl font-bold tabular-nums text-primary sm:text-2xl">{todayCheckOut}</p></div>}
        </div>}
        <p className="text-xs text-muted-foreground">{cycle === "payroll" ? `Payroll attendance covers ${payrollRangeLabel}. ` : ""}A present day is counted late when its earliest check-in is after {time12Hour(lateTime)}. Future dates, holidays, weekly offs, weekends, rest days, and approved leave are excluded from absent totals. “Not absent” is never counted as absent. Totals count unique attendance dates, not duplicate rows. Days missing from the attendance service response are not inferred.</p>
        {deductionDetails.length > 0 && <section className="rounded-2xl border bg-muted/10 p-4 sm:p-5"><div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-semibold">Pay-cut and deduction API data</h3><p className="mt-1 text-xs text-muted-foreground">Exact deduction-related fields returned by the attendance service for the selected month.</p></div><Badge>{deductionDetails.length} field{deductionDetails.length === 1 ? "" : "s"}</Badge></div><div className="mt-4 overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead><tr className="border-b text-xs uppercase tracking-wide text-muted-foreground"><th className="px-3 py-2 font-semibold">Date</th><th className="px-3 py-2 font-semibold">API field</th><th className="px-3 py-2 font-semibold">API value</th></tr></thead><tbody>{deductionDetails.map((detail, index) => <tr key={`${detail.date}-${detail.field}-${index}`} className="border-b last:border-0"><td className="whitespace-nowrap px-3 py-3">{detail.date}</td><td className="px-3 py-3 font-medium">{title(detail.field)}</td><td className="px-3 py-3">{text(detail.value)}</td></tr>)}</tbody></table></div></section>}
        {records.length === 0 ? <div className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">No attendance records found for {selectedRangeLabel}.</div> : filteredRecords.length === 0 ? <div className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">No {filter === "dayOff" ? "day off" : filter} records found for {selectedRangeLabel}.</div> : <><div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead><tr className="border-b text-xs uppercase tracking-wide text-muted-foreground"><th className="px-4 py-3 font-semibold">Date</th>{showCheckIn && <th className="px-4 py-3 font-semibold">Check in</th>}{showCheckOut && <th className="px-4 py-3 font-semibold">Check out</th>}{showWorkingHours && <th className="px-4 py-3 font-semibold">Working hours</th>}<th className="px-4 py-3 font-semibold">Status</th>{showEmployee && <th className="px-4 py-3 font-semibold">Employee</th>}{showJobTitle && <th className="px-4 py-3 font-semibold">Job title</th>}{showOffice && <th className="px-4 py-3 font-semibold">Office / attendance location</th>}{extras.map((key) => <th key={key} className="px-4 py-3 font-semibold">{title(key)}</th>)}</tr></thead><tbody>{pagedRecords.map((record, index) => { const colors = statusClasses(record, lateAfterMinutes); return <tr key={String(record.Id ?? record.id ?? (currentPage - 1) * effectivePageSize + index)} className={`border-b last:border-0 ${colors.row}`}><td className="whitespace-nowrap px-4 py-3">{valueFor(record, known[0])}</td>{showCheckIn && <td className="whitespace-nowrap px-4 py-3 font-medium tabular-nums">{time12Hour(timeFor(record, checkInField))}</td>}{showCheckOut && <td className="whitespace-nowrap px-4 py-3 font-medium tabular-nums">{time12Hour(timeFor(record, checkOutField))}</td>}{showWorkingHours && <td className="whitespace-nowrap px-4 py-3 font-semibold tabular-nums">{workedTime(record)}</td>}<td className="whitespace-nowrap px-4 py-3"><Badge className={colors.badge}>{attendanceStatus(record, lateAfterMinutes)}</Badge></td>{showEmployee && <td className="max-w-72 px-4 py-3 font-medium">{employeeFor(record)}</td>}{showJobTitle && <td className="max-w-72 px-4 py-3">{jobTitleFor(record)}</td>}{showOffice && <td className="max-w-72 px-4 py-3">{officeFor(record)}</td>}{extras.map((key) => <td key={key} className="max-w-72 whitespace-nowrap px-4 py-3">{text(record[key])}</td>)}</tr>; })}</tbody></table></div><div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4"><div className="flex flex-wrap items-center gap-3"><p className="text-sm text-muted-foreground">Showing {(currentPage - 1) * effectivePageSize + 1}–{Math.min(currentPage * effectivePageSize, filteredRecords.length)} of {filteredRecords.length} filtered records</p><label className="flex items-center gap-2 text-sm text-muted-foreground"><span>Rows</span><select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }} className="h-9 rounded-lg border bg-background px-2 text-foreground" aria-label="Rows per page"><option value={10}>10</option><option value={20}>20</option><option value={40}>40</option><option value={0}>All</option></select></label></div><div className="flex items-center gap-2"><Button type="button" variant="outline" size="sm" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft className="h-4 w-4" />Previous</Button><span className="text-sm tabular-nums">Page {currentPage} of {pageCount}</span><Button type="button" variant="outline" size="sm" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>Next<ChevronRight className="h-4 w-4" /></Button></div></div></>}
      </>}
    </CardContent>
  </Card>;
}

function Summary({ label, value, tone }: { label: string; value: number; tone: string }) {
  return <div className="rounded-2xl border bg-card p-4"><p className="text-xs font-medium text-muted-foreground">{label}</p><p className={`mt-2 text-3xl font-bold tabular-nums ${tone}`}>{value}</p></div>;
}
