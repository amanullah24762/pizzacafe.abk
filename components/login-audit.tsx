"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2, RefreshCw, ShieldCheck, UsersRound } from "lucide-react";
import { readJsonResponse } from "@/lib/client-response";
import { PrivateFeatureGate } from "@/components/private-feature-gate";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type LoginActivityRecord = {
  email: string;
  loggedInAt: string;
  deviceType?: "Desktop" | "Mobile" | "Tablet";
  deviceBrand?: string;
  deviceModel?: string;
  deviceDescription?: string;
  operatingSystem?: string;
  browser?: string;
  browserVersion?: string;
};

function pakistanDate(value: string) {
  return new Intl.DateTimeFormat("en-PK", { timeZone: "Asia/Karachi", dateStyle: "medium" }).format(new Date(value));
}

function pakistanTime(value: string) {
  return new Intl.DateTimeFormat("en-PK", { timeZone: "Asia/Karachi", timeStyle: "short" }).format(new Date(value));
}

function LoginActivityContent() {
  const [records, setRecords] = useState<LoginActivityRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 10;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void fetch("/api/login-activity", { cache: "no-store" }).then(async (response) => {
      const result = await readJsonResponse(response);
      if (!response.ok || !result.ok) throw new Error(result.message || "Unable to load login activity.");
      return Array.isArray(result.records) ? result.records as LoginActivityRecord[] : [];
      }).then((items) => { if (active) { setRecords(items); setPage(1); } })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load login activity."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reload]);

  const pageCount = Math.max(1, Math.ceil(records.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageRecords = records.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const showDevice = records.some((record) => Boolean(record.deviceType || record.deviceBrand || record.deviceModel || record.deviceDescription));
  const showOperatingSystem = records.some((record) => Boolean(record.operatingSystem));
  const showBrowser = records.some((record) => Boolean(record.browser));

  return <Card className="rounded-3xl border-blue-200">
    <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
      <div>
        <CardDescription className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-emerald-600" />Centralized · last 24 hours</CardDescription>
        <CardTitle className="mt-1 flex items-center gap-2"><UsersRound className="h-5 w-5 text-primary" />Login Activity</CardTitle>
      </div>
      <Button type="button" variant="outline" size="sm" disabled={loading} onClick={() => setReload((value) => value + 1)}>
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}Refresh
      </Button>
    </CardHeader>
    <CardContent className="space-y-4">
      <p className="rounded-xl border bg-muted/30 p-3 text-xs text-muted-foreground">Successful employee logins are shared across devices and automatically expire after 24 hours. Dates and times are shown in Pakistan Standard Time.</p>
      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {loading && records.length === 0 ? <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading login activity…</div>
        : records.length === 0 && !error ? <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">No successful logins in the last 24 hours.</p>
          : records.length > 0 && <><div className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm"><thead><tr className="border-b text-xs uppercase tracking-wide text-muted-foreground"><th className="px-3 py-3 font-semibold">Employee email</th>{showDevice && <th className="px-3 py-3 font-semibold">Device</th>}{showOperatingSystem && <th className="px-3 py-3 font-semibold">Operating system</th>}{showBrowser && <th className="px-3 py-3 font-semibold">Browser</th>}<th className="px-3 py-3 font-semibold">Login date</th><th className="px-3 py-3 font-semibold">Login time (PKT)</th></tr></thead><tbody>{pageRecords.map((record, index) => <tr key={`${record.loggedInAt}-${(currentPage - 1) * pageSize + index}`} className="border-b last:border-0"><td className="break-all px-3 py-3">{record.email}</td>{showDevice && <td className="px-3 py-3">{[record.deviceType, record.deviceBrand, record.deviceModel || record.deviceDescription].filter(Boolean).join(" · ")}</td>}{showOperatingSystem && <td className="px-3 py-3">{record.operatingSystem}</td>}{showBrowser && <td className="px-3 py-3">{record.browser ? `${record.browser}${record.browserVersion ? ` ${record.browserVersion}` : ""}` : ""}</td>}<td className="whitespace-nowrap px-3 py-3">{pakistanDate(record.loggedInAt)}</td><td className="whitespace-nowrap px-3 py-3">{pakistanTime(record.loggedInAt)}</td></tr>)}</tbody></table></div><div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4"><p className="text-sm text-muted-foreground">Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, records.length)} of {records.length} records</p><div className="flex items-center gap-2"><Button type="button" variant="outline" size="sm" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft className="h-4 w-4" />Previous</Button><span className="text-sm tabular-nums">Page {currentPage} of {pageCount}</span><Button type="button" variant="outline" size="sm" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>Next<ChevronRight className="h-4 w-4" /></Button></div></div></>}
    </CardContent>
  </Card>;
}

export function LoginAudit() {
  return <PrivateFeatureGate title="Login Activity is locked" description="Enter the separate private features password to view the last 24 hours of login records."><LoginActivityContent /></PrivateFeatureGate>;
}
