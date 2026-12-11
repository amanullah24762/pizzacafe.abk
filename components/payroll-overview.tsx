"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { readJsonResponse } from "@/lib/client-response";
import { ArrowRight, CalendarDays, ChevronLeft, ChevronRight, FileText, Loader2, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PrivateFeatureGate } from "@/components/private-feature-gate";

type PayrollPeriod = Record<string, unknown>;
function getText(record: PayrollPeriod, ...keys: string[]) {
  const wanted = new Set(keys.map((key) => key.replace(/[^a-z0-9]/gi, "").toLowerCase()));
  const search = (value: unknown, depth: number, parentKey = ""): string => {
    if (depth > 6 || value === null || value === undefined) return "";
    if (Array.isArray(value)) {
      for (const item of value) { const found = search(item, depth + 1, parentKey); if (found) return found; }
      return "";
    }
    if (typeof value !== "object") return "";
    const entries = Object.entries(value as Record<string, unknown>);
    for (const [key, item] of entries) {
      if (wanted.has(key.replace(/[^a-z0-9]/gi, "").toLowerCase()) && item !== undefined && item !== null && (typeof item !== "object" || item instanceof Date) && String(item).trim()) return String(item);
    }
    for (const [key, item] of entries) {
      const found = search(item, depth + 1, key);
      if (found) return found;
    }
    return "";
  }
  return search(record, 0);
}
function parsedDate(value: string) {
  if (!value) return null;
  const dotNet = value.match(/\/Date\((\d+)/);
  if (dotNet) {
    const date = new Date(Number(dotNet[1]));
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const dayFirst = value.match(/^([0-3]?\d)[-/]([01]?\d)[-/](\d{4})/);
  const date = dayFirst
    ? new Date(Number(dayFirst[3]), Number(dayFirst[2]) - 1, Number(dayFirst[1]))
    : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}
function currentPeriod(item: PayrollPeriod) {
  const now = new Date(); const year = String(now.getFullYear()); const shortYear = year.slice(-2); const month = String(now.getMonth() + 1).padStart(2, "0"); const monthName = now.toLocaleString("en-US", { month: "long" }).toLowerCase(); const monthShort = now.toLocaleString("en-US", { month: "short" }).toLowerCase();
  const itemYear = getText(item, "Year", "PayrollYear", "PeriodYear"); const itemMonth = getText(item, "Month", "PayrollMonth", "PeriodMonth", "MonthName", "PayrollMonthName").toLowerCase();
  if (itemYear === year && (itemMonth === month || itemMonth === String(now.getMonth() + 1) || itemMonth.includes(monthName))) return true;
  const start = parsedDate(getText(item, "FromDate", "StartDate", "PeriodStartDate", "PayrollFromDate"));
  const end = parsedDate(getText(item, "ToDate", "EndDate", "PeriodEndDate", "PayrollToDate"));
  if (start && end && now >= start && now <= end) return true;
  const periodDate = parsedDate(getText(item, "PeriodDate", "PayrollDate", "SalaryMonth"));
  if (periodDate && periodDate.getFullYear() === now.getFullYear() && periodDate.getMonth() === now.getMonth()) return true;
  const rawValues = Object.values(item).filter((value) => typeof value === "string" || typeof value === "number").map(String).join(" ").toLowerCase();
  const values = rawValues.replace(/[^a-z0-9]+/g, " ");
  const compact = rawValues.replace(/[^a-z0-9]/g, "");
  return values.includes(`${year} ${month}`) || values.includes(`${month} ${year}`)
    || values.includes(`${monthName} ${year}`) || values.includes(`${year} ${monthName}`)
    || values.includes(`${monthShort} ${year}`) || values.includes(`${year} ${monthShort}`)
    || values.includes(`${monthShort} ${shortYear}`) || values.includes(`${monthName} ${shortYear}`)
    || compact.includes(`${year}${month}`) || compact.includes(`${month}${year}`)
    || compact.includes(`${monthShort}${shortYear}`) || compact.includes(`${monthName}${shortYear}`);
}
function periodId(period: PayrollPeriod) { return getText(period, "PeriodId", "PayrollPeriodId", "SalaryPeriodId", "SalaryPeriodID", "PeriodID", "PayrollPeriodID", "Period_Id"); }
function periodName(period: PayrollPeriod, index: number) { return getText(period, "PeriodName", "PayrollPeriodName", "Period", "MonthName", "SalaryMonth", "Title", "Name", "Text", "Label", "Description") || `Payroll period ${index + 1}`; }
export function PayrollOverview({ protectedOwner = false }: { protectedOwner?: boolean }) {
  const [periods, setPeriods] = useState<PayrollPeriod[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(6);
  useEffect(() => {
    let active = true;
    setLoading(true); setError("");
    void fetch("/api/payroll/periods", { cache: "no-store" }).then(async (response) => {
      const result = await readJsonResponse(response);
      if (!response.ok || !result.ok) throw new Error(result.message || "Unable to load payroll periods.");
      return Array.isArray(result.periods) ? result.periods as PayrollPeriod[] : [];
    }).then((items) => {
      if (!active) return;
      setPeriods(items);
      setPage(1);
      const current = items.find(currentPeriod) ?? items[0];
      setSelectedId(periodId(current ?? {}));
      if (!items.length) setError("No payroll periods were returned for this employee.");
    }).catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load payroll periods."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reload]);

  const current = periods.find(currentPeriod) ?? periods[0];
  const selected = periods.find((period) => periodId(period) === selectedId);
  const preview = selected ?? current;
  const href = selectedId ? `/payroll/payslip?periodId=${encodeURIComponent(selectedId)}` : "";
  const effectivePageSize = pageSize === 0 ? Math.max(periods.length, 1) : pageSize;
  const pageCount = Math.max(1, Math.ceil(periods.length / effectivePageSize));
  const currentPage = Math.min(page, pageCount);
  const firstPeriodIndex = (currentPage - 1) * effectivePageSize;
  const pagedPeriods = periods.slice(firstPeriodIndex, firstPeriodIndex + effectivePageSize);
  return <div className="min-w-0 space-y-4 sm:space-y-6"><section className="rounded-2xl border bg-card p-5 sm:rounded-3xl sm:p-8"><p className="text-sm font-semibold text-primary">Payroll center</p><h1 className="mt-1 text-2xl font-bold sm:text-3xl">Payslips</h1><p className="mt-2 text-sm text-muted-foreground sm:text-base">Choose a payroll month to open its payslip in a dedicated page.</p></section>
    <Card className="rounded-3xl"><CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4"><div><CardDescription>Available payroll periods</CardDescription><CardTitle className="mt-1 flex items-center gap-2"><CalendarDays className="h-5 w-5 text-primary" />Monthly payroll</CardTitle></div><Button type="button" variant="outline" size="sm" disabled={loading} onClick={() => setReload((value) => value + 1)}><RefreshCw className="h-4 w-4" />Refresh</Button></CardHeader><CardContent className="space-y-4">{loading ? <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading payroll periods…</div> : error ? <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div> : <>
      {current && <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide">Current month payslip</p><p className="mt-1 text-lg font-bold">{periodName(current, periods.indexOf(current))}</p><p className="mt-1 text-xs text-emerald-800">Period ID {periodId(current)}</p></div><Badge className="border-emerald-300 bg-white text-emerald-800">Current period</Badge></div><Button asChild className="mt-4"><Link href={`/payroll/payslip?periodId=${encodeURIComponent(periodId(current))}`}><FileText className="h-4 w-4" />Open current payslip<ArrowRight className="h-4 w-4" /></Link></Button></div>}
      <div className="grid gap-3 sm:grid-cols-2">{pagedPeriods.map((period, pageIndex) => { const index = firstPeriodIndex + pageIndex; const id = periodId(period); const isCurrent = currentPeriod(period); return <article key={id || index} className={`min-w-0 rounded-2xl border p-4 ${id === selectedId ? "border-primary bg-primary/5" : ""}`}><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="break-words font-semibold">{periodName(period, index)}</p><p className="mt-1 break-all text-xs text-muted-foreground">Period ID: {id || "not provided"}</p></div>{isCurrent && <Badge className="shrink-0">Current</Badge>}</div><div className="mt-4 grid gap-2 min-[380px]:grid-cols-2"><Button type="button" size="sm" variant="outline" className="w-full" onClick={() => setSelectedId(id)} disabled={!id}>Select</Button>{id && <Button asChild size="sm" className="w-full"><Link href={`/payroll/payslip?periodId=${encodeURIComponent(id)}`}><FileText className="h-4 w-4" />Open payslip</Link></Button>}</div></article>; })}</div>
      {periods.length > 0 && <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4"><div className="flex flex-wrap items-center gap-3"><p className="text-sm text-muted-foreground">Showing {firstPeriodIndex + 1}–{Math.min(firstPeriodIndex + effectivePageSize, periods.length)} of {periods.length} periods</p><label className="flex items-center gap-2 text-sm text-muted-foreground"><span>Per page</span><select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }} className="h-9 rounded-lg border bg-background px-2 text-foreground"><option value={6}>6</option><option value={12}>12</option><option value={24}>24</option><option value={0}>All</option></select></label></div><div className="flex items-center gap-2"><Button type="button" variant="outline" size="sm" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft className="h-4 w-4" />Previous</Button><span className="text-sm tabular-nums">Page {currentPage} of {pageCount}</span><Button type="button" variant="outline" size="sm" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>Next<ChevronRight className="h-4 w-4" /></Button></div></div>}
      {href && selected && <p className="text-xs text-muted-foreground">Selected: {periodName(selected, periods.indexOf(selected))}</p>}
      {preview && periodId(preview) && (protectedOwner ? <PrivateFeatureGate title="Personal payslip is locked" description="Unlock your personal payslip to view its preview."><section className="min-w-0 overflow-hidden rounded-2xl border bg-card"><div className="border-b px-4 py-3"><p className="font-semibold">Selected payslip preview</p><p className="break-words text-xs text-muted-foreground">{periodName(preview, periods.indexOf(preview))} · Period ID {periodId(preview)}</p></div><iframe key={periodId(preview)} title="Selected payslip" src={`/api/payroll/payslip?periodId=${encodeURIComponent(periodId(preview))}`} className="h-[65svh] min-h-[420px] w-full bg-white sm:h-[70vh] sm:min-h-[560px]" sandbox="allow-same-origin" /></section></PrivateFeatureGate> : <section className="min-w-0 overflow-hidden rounded-2xl border bg-card"><div className="border-b px-4 py-3"><p className="font-semibold">Selected payslip preview</p><p className="break-words text-xs text-muted-foreground">{periodName(preview, periods.indexOf(preview))} · Period ID {periodId(preview)}</p></div><iframe key={periodId(preview)} title="Selected payslip" src={`/api/payroll/payslip?periodId=${encodeURIComponent(periodId(preview))}`} className="h-[65svh] min-h-[420px] w-full bg-white sm:h-[70vh] sm:min-h-[560px]" sandbox="allow-same-origin" /></section>)}
    </>}</CardContent></Card>
  </div>;
}
