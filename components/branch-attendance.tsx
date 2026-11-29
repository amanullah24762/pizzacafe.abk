"use client";

import { useEffect, useRef, useState } from "react";
import { readJsonResponse } from "@/lib/client-response";
import { ArrowDownRight, ArrowUpRight, Check, ChevronDown, Loader2, MapPin, ShieldCheck, ShieldQuestion, ShieldX } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type Branch = { id: string; name: string; latitude: string; longitude: string; radiusMeters: number | null; mobileAttendanceAllowed?: boolean | null };
type AttendanceState = "not_checked_in" | "checked_in" | "checked_out";
type Props = { csrf: string; employeeKey: string; initialState: AttendanceState; checkedInAt?: string };

function todayKey() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function attendanceTime(record: Record<string, unknown>, pattern: RegExp) {
  const normalizedKey = /out/i.test(pattern.source) ? "checkOutTime" : "checkInTime";
  if (Object.prototype.hasOwnProperty.call(record, normalizedKey)) return record[normalizedKey] ? String(record[normalizedKey]) : "";
  const entry = Object.entries(record)
    .filter(([key, value]) => pattern.test(key) && !/shift|schedule|scheduled|office|duty|roster|standard|expected/i.test(key) && value !== undefined && value !== null && value !== "" && typeof value !== "boolean" && !/flag|status|count/i.test(key))
    .sort(([left], [right]) => Number(/time/i.test(right)) - Number(/time/i.test(left)))[0];
  return entry ? String(entry[1]) : "";
}

function permissionLabel(branch: Branch) {
  return branch.mobileAttendanceAllowed === true ? "Allowed" : branch.mobileAttendanceAllowed === false ? "Not Allowed" : "Unknown";
}

export function BranchAttendance({ csrf, employeeKey, initialState, checkedInAt: initialTime }: Props) {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState("");
  const [state, setState] = useState<AttendanceState>(initialState);
  const [checkedInAt, setCheckedInAt] = useState(initialTime);
  const [checkedOutAt, setCheckedOutAt] = useState<string>();
  const [todayCheckIn, setTodayCheckIn] = useState("");
  const [todayCheckOut, setTodayCheckOut] = useState("");
  const [loading, setLoading] = useState(true);
  const [attendanceLoading, setAttendanceLoading] = useState(true);
  const [attendanceVerified, setAttendanceVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [permissionNote, setPermissionNote] = useState("");
  const [branchMenuOpen, setBranchMenuOpen] = useState(false);
  const branchMenuRef = useRef<HTMLDivElement>(null);
  const [timeError, setTimeError] = useState("");
  const storageKey = `quickcheck-location:${employeeKey}`;

  useEffect(() => {
    function closeMenu(event: MouseEvent) {
      if (!branchMenuRef.current?.contains(event.target as Node)) setBranchMenuOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setBranchMenuOpen(false);
    }
    document.addEventListener("mousedown", closeMenu);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeMenu);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  useEffect(() => {
    let active = true;
    setTimeError("");
    setAttendanceLoading(true);
    setAttendanceVerified(false);
    void fetch("/api/attendance/locations", { cache: "no-store" })
      .then(async (response) => {
        const result = await readJsonResponse(response);
        if (!response.ok || !result.ok) throw new Error(result.message || "Unable to load your branches.");
        return result as { locations: Branch[]; allowedBranches: string[]; permissionKnown: boolean };
      })
      .then((result) => {
        if (!active) return;
        const items = Array.isArray(result.locations) ? result.locations : [];
        setBranches(items);
        const saved = window.localStorage.getItem(storageKey);
        const selected = items.find((item) => item.id === saved) ?? items[0];
        if (selected) {
          setBranchId(selected.id);
          window.localStorage.setItem(storageKey, selected.id);
          if (selected.mobileAttendanceAllowed === true) setPermissionNote(`Mobile attendance is allowed at ${selected.name}.`);
          else if (selected.mobileAttendanceAllowed === false) setPermissionNote(result.allowedBranches.length > 0 ? `Mobile attendance is not allowed at ${selected.name}. Allowed branches: ${result.allowedBranches.join(", ")}.` : `Mobile attendance is not allowed at any scanned branch.`);
          else setPermissionNote(`QuickCheck did not return a branch-level mobile attendance permission for ${selected.name}.`);
        }
        else setError("No attendance branches are assigned to your account.");
      })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load your branches."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [storageKey]);

  useEffect(() => {
    let active = true;
    const now = new Date();
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    void fetch(`/api/attendance/history?month=${month}`, { cache: "no-store" })
      .then(async (response) => {
        const result = await readJsonResponse(response);
        if (!response.ok || !result.ok) throw new Error(result.message || "Could not load today’s attendance times.");
        return {
          records: Array.isArray(result.records) ? result.records as Record<string, unknown>[] : [],
          today: result.today as { checkInTime?: string | null; checkOutTime?: string | null } | undefined,
        };
      })
      .then(({ records, today }) => {
        if (!active) return;
        const dateKey = todayKey();
        const todayRecords = records.filter((record) => {
          const dateField = Object.entries(record).find(([key, value]) => /^(?!.*check.?in)(?!.*check.?out).*(?:date|attendance.?day)$/i.test(key) && value !== undefined && value !== null);
          return dateField ? String(dateField[1]).slice(0, 10) === dateKey : false;
        });
        const checkIn = today?.checkInTime || todayRecords.map((record) => attendanceTime(record, /check.?in|in.?time|arrival/i)).find(Boolean) || "";
        const checkOut = today?.checkOutTime || todayRecords.map((record) => attendanceTime(record, /check.?out|out.?time|departure/i)).find(Boolean) || "";
        setTodayCheckIn(checkIn);
        setTodayCheckOut(checkOut);
        if (checkOut) setState("checked_out");
        else if (checkIn) setState("checked_in");
        else setState("not_checked_in");
        setAttendanceVerified(true);
      })
      .catch((cause) => { if (active) setTimeError(cause instanceof Error ? cause.message : "Could not load today’s attendance times."); })
      .finally(() => { if (active) setAttendanceLoading(false); });
    return () => { active = false; };
  }, []);

  const selectedBranch = branches.find((branch) => branch.id === branchId);
  const allowedBranchCount = branches.filter((branch) => branch.mobileAttendanceAllowed === true).length;
  const blockedBranchCount = branches.filter((branch) => branch.mobileAttendanceAllowed === false).length;
  const unknownBranchCount = branches.filter((branch) => branch.mobileAttendanceAllowed == null).length;
  function selectBranch(value: string) {
    setBranchId(value);
    setBranchMenuOpen(false);
    window.localStorage.setItem(storageKey, value);
    setError("");
    const branch = branches.find((item) => item.id === value);
    const allowed = branches.filter((item) => item.mobileAttendanceAllowed === true).map((item) => item.name);
    if (!branch) setPermissionNote("");
    else if (branch.mobileAttendanceAllowed === true) setPermissionNote(`Mobile attendance is allowed at ${branch.name}.`);
    else if (branch.mobileAttendanceAllowed === false) setPermissionNote(allowed.length > 0 ? `Mobile attendance is not allowed at ${branch.name}. Allowed branches: ${allowed.join(", ")}.` : "Mobile attendance is not allowed at any scanned branch.");
    else setPermissionNote(`QuickCheck did not return a branch-level mobile attendance permission for ${branch.name}.`);
  }

  async function submit(checkType: "0" | "1") {
    if (!branchId) { setError("Choose your branch before marking attendance."); return; }
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/attendance/check-in", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ locationId: branchId, checkType }),
      });
      const result = await readJsonResponse(response);
      if (!response.ok) throw new Error(result.message || "Attendance was not confirmed.");
      const attendance = result.attendance as { checkedInAt?: string | null; checkedOutAt?: string | null } | undefined;
      const now = new Date().toISOString();
      setState(checkType === "0" ? "checked_in" : "checked_out");
      setCheckedInAt(checkType === "0" ? attendance?.checkedInAt ?? now : checkedInAt);
      setCheckedOutAt(checkType === "1" ? attendance?.checkedOutAt ?? now : undefined);
      if (checkType === "0") setTodayCheckIn(new Date(attendance?.checkedInAt ?? now).toLocaleTimeString());
      else setTodayCheckOut(new Date(attendance?.checkedOutAt ?? now).toLocaleTimeString());
      window.dispatchEvent(new Event("quickcheck:attendance-updated"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to mark attendance.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="min-w-0 overflow-hidden rounded-2xl shadow-sm sm:rounded-3xl">
      <CardHeader className="border-b bg-muted/20 px-6 py-5 sm:px-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0"><CardDescription>Branch-specific attendance</CardDescription><CardTitle className="mt-1 break-words text-xl sm:text-2xl">{attendanceLoading ? "Checking today’s status…" : state === "checked_in" ? "Checked in" : state === "checked_out" ? "Checked out" : "Not checked in"}</CardTitle></div>
          <Badge className="shrink-0">{attendanceLoading ? "Loading" : state === "checked_in" ? "Active" : state === "checked_out" ? "Completed" : "Awaiting"}</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-5 p-5 sm:p-8">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2"><label htmlFor="attendance-branch" className="text-sm font-semibold">Your branch / location</label>{selectedBranch && <Badge className={selectedBranch.mobileAttendanceAllowed === true ? "attendance-badge-present" : selectedBranch.mobileAttendanceAllowed === false ? "attendance-badge-absent" : "bg-muted text-muted-foreground"}>{permissionLabel(selectedBranch)}</Badge>}</div>
          {branches.length > 0 && <div className="flex flex-wrap gap-2 text-xs"><span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700">Allowed {allowedBranchCount}</span><span className="rounded-full border border-red-200 bg-red-50 px-2.5 py-1 font-semibold text-red-700">Not allowed {blockedBranchCount}</span>{unknownBranchCount > 0 && <span className="rounded-full border bg-muted px-2.5 py-1 font-semibold text-muted-foreground">Unknown {unknownBranchCount}</span>}</div>}
          <div ref={branchMenuRef} className="relative">
            <button id="attendance-branch" type="button" aria-haspopup="listbox" aria-expanded={branchMenuOpen} disabled={loading || branches.length === 0} onClick={() => setBranchMenuOpen((open) => !open)} className="flex min-h-12 w-full items-center gap-3 rounded-xl border-2 border-primary/20 bg-card px-3 py-2.5 text-left text-sm shadow-sm outline-none transition hover:border-primary/50 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-60">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><MapPin className="h-4 w-4" /></span>
              <span className="min-w-0 flex-1"><span className="block truncate font-semibold text-foreground">{loading ? "Loading your branches…" : selectedBranch?.name ?? "Select a branch"}</span>{selectedBranch && <span className={`mt-0.5 block text-xs font-medium ${selectedBranch.mobileAttendanceAllowed === true ? "text-emerald-700 dark:text-emerald-300" : selectedBranch.mobileAttendanceAllowed === false ? "text-red-700 dark:text-red-300" : "text-muted-foreground"}`}>{permissionLabel(selectedBranch)}</span>}</span>
              <ChevronDown className={`h-5 w-5 shrink-0 text-muted-foreground transition-transform ${branchMenuOpen ? "rotate-180" : ""}`} />
            </button>
            {branchMenuOpen && <div role="listbox" aria-label="Branch and mobile attendance permission" className="relative mt-2 max-h-80 w-full overflow-y-auto overscroll-contain rounded-2xl border bg-card p-2 text-card-foreground shadow-xl ring-1 ring-black/5 dark:ring-white/10">
              <div className="sticky top-0 z-10 mb-1 rounded-xl border-b bg-card/95 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground shadow-sm backdrop-blur">Select branch · {branches.length} locations</div>
              {branches.map((branch) => {
                const selected = branch.id === branchId;
                const allowed = branch.mobileAttendanceAllowed === true;
                const denied = branch.mobileAttendanceAllowed === false;
                const PermissionIcon = allowed ? ShieldCheck : denied ? ShieldX : ShieldQuestion;
                return <button key={branch.id} type="button" role="option" aria-selected={selected} onClick={() => selectBranch(branch.id)} className={`mb-1 flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left transition last:mb-0 ${selected ? "border-primary/40 bg-primary/10 ring-1 ring-primary/20" : "border-transparent hover:border-border hover:bg-muted/70"}`}>
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${allowed ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : denied ? "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300" : "bg-muted text-muted-foreground"}`}><PermissionIcon className="h-4 w-4" /></span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{branch.name}</span><span className={`mt-0.5 block text-xs font-medium ${allowed ? "text-emerald-700 dark:text-emerald-300" : denied ? "text-red-700 dark:text-red-300" : "text-muted-foreground"}`}>{permissionLabel(branch)}</span></span>
                  {selected && <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"><Check className="h-3.5 w-3.5" /></span>}
                </button>;
              })}
            </div>}
          </div>
          {selectedBranch && <p className="break-words text-xs leading-5 text-muted-foreground">Attendance uses this branch’s configured coordinates: <span className="break-all">{selectedBranch.latitude}, {selectedBranch.longitude}</span>{selectedBranch.radiusMeters ? ` · radius ${selectedBranch.radiusMeters} m` : ""}</p>}
          {permissionNote && <div className={`rounded-xl border p-3 text-sm ${selectedBranch?.mobileAttendanceAllowed === true ? "border-emerald-200 bg-emerald-50 text-emerald-700" : selectedBranch?.mobileAttendanceAllowed === false ? "border-amber-200 bg-amber-50 text-amber-800" : "bg-muted text-muted-foreground"}`}>{permissionNote}</div>}
        </div>
        {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Button size="lg" className="h-20 flex-col" disabled={!selectedBranch || selectedBranch.mobileAttendanceAllowed !== true || busy || attendanceLoading || !attendanceVerified || state !== "not_checked_in"} onClick={() => void submit("0")}><ArrowDownRight className="h-6 w-6" />{selectedBranch && selectedBranch.mobileAttendanceAllowed !== true ? "Check In unavailable" : attendanceLoading ? "Checking status…" : !attendanceVerified ? "Status unavailable" : busy ? <Loader2 className="h-4 w-4 animate-spin" /> : state === "not_checked_in" ? "Check In" : "Check In recorded"}</Button>
          <Button size="lg" variant="outline" className="h-20 flex-col" disabled={!selectedBranch || selectedBranch.mobileAttendanceAllowed !== true || busy || attendanceLoading || !attendanceVerified || state !== "checked_in"} onClick={() => void submit("1")}><ArrowUpRight className="h-6 w-6" />{selectedBranch && selectedBranch.mobileAttendanceAllowed !== true ? "Check Out unavailable" : attendanceLoading ? "Checking status…" : !attendanceVerified ? "Status unavailable" : busy ? <Loader2 className="h-4 w-4 animate-spin" /> : state === "checked_out" ? "Check Out recorded" : "Check Out"}</Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="min-w-0 rounded-2xl border bg-background p-4"><p className="text-xs font-medium text-muted-foreground">Today’s check-in time</p><p className="mt-2 break-words text-lg font-bold tabular-nums text-emerald-700 sm:text-xl">{todayCheckIn || (checkedInAt ? new Date(checkedInAt).toLocaleTimeString() : "—")}</p></div>
          <div className="min-w-0 rounded-2xl border bg-background p-4"><p className="text-xs font-medium text-muted-foreground">Today’s check-out time</p><p className="mt-2 break-words text-lg font-bold tabular-nums text-primary sm:text-xl">{todayCheckOut || (checkedOutAt ? new Date(checkedOutAt).toLocaleTimeString() : "—")}</p></div>
        </div>
        {timeError && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">Times could not be loaded: {timeError}</div>}
      </CardContent>
    </Card>
  );
}
