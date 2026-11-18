"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Plus, RefreshCw, ShieldCheck, Trash2, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BrowserLoginRecord, pakistanDate, pakistanDateTime, readRecentLoginRecords, readTrackedEmployees, TrackedEmployee, writeTrackedEmployees } from "@/lib/browser-login-tracking";

export function LoginAudit() {
  const [employees, setEmployees] = useState<TrackedEmployee[]>([]);
  const [records, setRecords] = useState<BrowserLoginRecord[]>([]);
  const [emailInput, setEmailInput] = useState("");
  const [query, setQuery] = useState("");
  const [date, setDate] = useState("");
  const [error, setError] = useState("");

  const reload = useCallback(() => {
    try {
      setEmployees(readTrackedEmployees());
      setRecords(readRecentLoginRecords());
      setError("");
    } catch {
      setError("Browser storage is unavailable. Check this browser’s privacy/storage settings.");
    }
  }, []);

  useEffect(() => {
    setDate(pakistanDate(new Date()));
    reload();
    const handleStorage = () => reload();
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [reload]);

  function saveEmployees(next: TrackedEmployee[]) {
    try {
      writeTrackedEmployees(next);
      setEmployees(next);
      setError("");
    } catch {
      setError("Could not save employee settings in this browser.");
    }
  }

  function addEmployee(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = emailInput.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) { setError("Enter a valid employee email address."); return; }
    if (employees.some((employee) => employee.email === email)) { setError("This email is already in the list."); return; }
    saveEmployees([...employees, { email, enabled: true }]);
    setEmailInput("");
  }

  const filteredEmployees = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return employees.filter((employee) => !normalizedQuery || employee.email.includes(normalizedQuery));
  }, [employees, query]);

  const loggedInEmails = new Set(records
    .filter((record) => pakistanDate(record.loggedInAt) === date)
    .map((record) => record.email.toLowerCase()));
  const filteredLogins = records
    .filter((record) => pakistanDate(record.loggedInAt) === date)
    .filter((record) => !query.trim() || record.email.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((left, right) => right.loggedInAt.localeCompare(left.loggedInAt));
  const loginCount = employees.filter((employee) => employee.enabled && loggedInEmails.has(employee.email)).length;

  return <Card className="rounded-3xl border-blue-200">
    <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
      <div>
        <CardDescription className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-emerald-600" />Stored only in this browser</CardDescription>
        <CardTitle className="mt-1 flex items-center gap-2"><UsersRound className="h-5 w-5 text-primary" />Login tracking &amp; employees</CardTitle>
      </div>
      <Button type="button" variant="outline" size="sm" onClick={reload}><RefreshCw className="h-4 w-4" />Refresh</Button>
    </CardHeader>
    <CardContent className="space-y-6">
      <p className="rounded-xl border bg-muted/30 p-3 text-xs text-muted-foreground">Records and employee settings stay in this browser’s local storage. They are not shared with other devices, can be edited or cleared by this browser’s user, and expired entries are removed the next time this section is opened or refreshed.</p>
      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      <section className="space-y-3">
        <div><h3 className="font-semibold">Authorized employees</h3><p className="text-sm text-muted-foreground">Only enabled email addresses are recorded after a successful login on this browser.</p></div>
        <form onSubmit={addEmployee} className="flex flex-col gap-2 sm:flex-row"><Input type="email" value={emailInput} onChange={(event) => setEmailInput(event.target.value)} placeholder="employee@company.com" aria-label="Employee email" /><Button type="submit"><Plus className="h-4 w-4" />Add employee</Button></form>
        {employees.length === 0 ? <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">No employee emails added in this browser yet.</p> : <div className="space-y-2">{employees.map((employee) => <div key={employee.email} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3"><span className="break-all text-sm font-medium">{employee.email}</span><div className="flex items-center gap-2"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={employee.enabled} onChange={(event) => saveEmployees(employees.map((item) => item.email === employee.email ? { ...item, enabled: event.target.checked } : item))} />Enabled</label><Button type="button" variant="ghost" size="icon" aria-label={`Remove ${employee.email}`} onClick={() => saveEmployees(employees.filter((item) => item.email !== employee.email))}><Trash2 className="h-4 w-4 text-red-600" /></Button></div></div>)}</div>}
      </section>
      <section className="space-y-4 border-t pt-5">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><h3 className="font-semibold">Login activity</h3><p className="text-sm text-muted-foreground">{loginCount} enabled employee{loginCount === 1 ? "" : "s"} logged in on this browser for the selected day.</p></div><div className="flex flex-wrap gap-2"><Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search email" aria-label="Search employee email" className="w-48" /><Input type="date" value={date} onChange={(event) => setDate(event.target.value)} aria-label="Filter login date" /></div></div>
        {filteredEmployees.length === 0 ? <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">No authorized employees match this search.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead><tr className="border-b text-xs uppercase tracking-wide text-muted-foreground"><th className="px-3 py-3 font-semibold">Employee email</th><th className="px-3 py-3 font-semibold">Tracking</th><th className="px-3 py-3 font-semibold">Login status</th><th className="px-3 py-3 font-semibold">Login time (Pakistan)</th></tr></thead><tbody>{filteredEmployees.map((employee) => {
          const latest = filteredLogins.find((record) => record.email.toLowerCase() === employee.email);
          return <tr key={employee.email} className="border-b last:border-0"><td className="break-all px-3 py-3">{employee.email}</td><td className="px-3 py-3">{employee.enabled ? "Enabled" : "Disabled"}</td><td className="px-3 py-3">{!employee.enabled ? "Not tracked" : latest ? "Logged in" : "Not logged in"}</td><td className="whitespace-nowrap px-3 py-3">{latest ? pakistanDateTime(latest.loggedInAt) : "—"}</td></tr>;
        })}</tbody></table></div>}
      </section>
    </CardContent>
  </Card>;
}
