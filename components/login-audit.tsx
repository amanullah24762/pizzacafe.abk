"use client";

import { useEffect, useState } from "react";
import { Loader2, RefreshCw, ShieldCheck, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type AuditEntry = { email: string; name: string | null; employeeId: string | null; loggedInAt: string };

export function LoginAudit() {
  const [entries, setEntries] = useState<AuditEntry[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState(""); const [reload, setReload] = useState(0);
  useEffect(() => {
    let active = true; setLoading(true); setError("");
    void fetch("/api/login-audit", { cache: "no-store" }).then(async (response) => { const result = await response.json(); if (!response.ok || !result.ok) throw new Error(result.message || "Unable to load login records."); return Array.isArray(result.entries) ? result.entries as AuditEntry[] : []; }).then((items) => { if (active) setEntries(items); }).catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load login records."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reload]);
  return <Card className="rounded-3xl border-blue-200"><CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3"><div><CardDescription className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-emerald-600" />Visible only to the authorized account</CardDescription><CardTitle className="mt-1 flex items-center gap-2"><UsersRound className="h-5 w-5 text-primary" />Today&apos;s employee logins</CardTitle></div><Button type="button" variant="outline" size="sm" disabled={loading} onClick={() => setReload((value) => value + 1)}>{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}Refresh</Button></CardHeader><CardContent>{error ? <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div> : loading ? <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading today&apos;s login records…</div> : entries.length === 0 ? <p className="rounded-xl border border-dashed p-5 text-sm text-muted-foreground">No successful employee logins have been recorded on this server instance today.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead><tr className="border-b text-xs uppercase tracking-wide text-muted-foreground"><th className="px-3 py-3 font-semibold">Employee</th><th className="px-3 py-3 font-semibold">Employee ID</th><th className="px-3 py-3 font-semibold">Email</th><th className="px-3 py-3 font-semibold">Login time</th></tr></thead><tbody>{entries.map((entry, index) => <tr key={`${entry.loggedInAt}-${entry.email}-${index}`} className="border-b last:border-0"><td className="px-3 py-3 font-medium">{entry.name || entry.email.split("@")[0]}</td><td className="px-3 py-3">{entry.employeeId || "—"}</td><td className="px-3 py-3">{entry.email}</td><td className="whitespace-nowrap px-3 py-3">{new Date(entry.loggedInAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "medium" })}</td></tr>)}</tbody></table></div>}<p className="mt-4 text-xs text-muted-foreground">Temporary in-memory records can reset when Vercel restarts, redeploys, or serves another instance.</p></CardContent></Card>;
}

