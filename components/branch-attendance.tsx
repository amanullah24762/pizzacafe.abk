"use client";

import { useEffect, useState } from "react";
import { readJsonResponse } from "@/lib/client-response";
import { ArrowDownRight, ArrowUpRight, Loader2, MapPin } from "lucide-react";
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
  const [timeError, setTimeError] = useState("");
  const storageKey = `quickcheck-location:${employeeKey}`;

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
  function selectBranch(value: string) {
    setBranchId(value);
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
          <label htmlFor="attendance-branch" className="text-sm font-semibold">Your branch / location</label>
          <div className="relative"><MapPin className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><select id="attendance-branch" className="h-11 w-full rounded-xl border bg-background pl-10 pr-3 text-sm" value={branchId} disabled={loading || branches.length === 0} onChange={(event) => selectBranch(event.target.value)}><option value="">{loading ? "Loading your branches…" : "Select a branch"}</option>{branches.map((branch) => <option value={branch.id} key={branch.id}>{branch.name}</option>)}</select></div>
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
