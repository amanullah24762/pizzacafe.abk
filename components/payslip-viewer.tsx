"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Calculator, Download, FileText, Loader2, RotateCcw, Save } from "lucide-react";
import { readJsonResponse } from "@/lib/client-response";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PrivateFeatureGate } from "@/components/private-feature-gate";

type DeductionSummary = {
  grossSalary: number | null;
  highestGrossSalary: number | null;
  periodGrossSalary: number | null;
  netSalary: number | null;
  totalDeductions: number | null;
  explicitTotalDeductions: number | null;
  payslipTotalDeductions: number | null;
  totalSource: "payslip" | "gross-minus-net" | "highest-gross-minus-net" | null;
  scannedPeriodCount: number;
  grossPeriodCount: number;
  deductions: Array<{ key: string; label: string; amount: number }>;
  payrollPeriodDays: number;
  payrollDaySource: "26-to-25-cycle" | "30-day-fallback";
  periodFromDate: string | null;
  periodToDate: string | null;
  perDaySalary: number | null;
  customGrossSalary: number | null;
  calculationGrossSalary: number | null;
  attendanceDeductedDays: number;
  attendanceDeductionAmount: number | null;
  attendanceDeductionDifference: number | null;
  payslipAttendanceDeduction: number | null;
  attendanceMatchStatus: "matched" | "difference" | "unavailable";
  attendanceAnalysis: {
    recordsAvailable: boolean;
    explicitDays: number;
    explicitDates: Array<{ date: string; days: number }>;
    lateDates: string[];
    latePenaltyGroups: string[][];
    latePenaltyDays: number;
    additionalLatePenaltyDays: number;
    totalDays: number;
    lateTime: string;
  };
};

export function PayslipViewer({ periodId, csrf, protectedOwner = false }: { periodId: string; csrf: string; protectedOwner?: boolean }) {
  const content = <PayslipContent periodId={periodId} csrf={csrf} />;
  return protectedOwner
    ? <PrivateFeatureGate title="Personal payslip is locked" description="Verify the separate private features password to view your personal payslip.">{content}</PrivateFeatureGate>
    : content;
}

function PayslipContent({ periodId, csrf }: { periodId: string; csrf: string }) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [deductions, setDeductions] = useState<DeductionSummary | null>(null);
  const [deductionLoading, setDeductionLoading] = useState(true);
  const [deductionError, setDeductionError] = useState("");
  const [grossSalaryInput, setGrossSalaryInput] = useState("");
  const [savedGrossSalary, setSavedGrossSalary] = useState<number | null>(null);
  const [savingGrossSalary, setSavingGrossSalary] = useState(false);
  const [grossSalaryMessage, setGrossSalaryMessage] = useState("");

  useEffect(() => {
    if (!periodId) return;
    let active = true;
    setDeductionLoading(true); setDeductionError("");
    void fetch(`/api/payroll/deductions?periodId=${encodeURIComponent(periodId)}`, { cache: "no-store" })
      .then(async (response) => {
        const result = await readJsonResponse(response);
        if (!response.ok || !result.ok) throw new Error(result.message || "Unable to calculate deductions.");
        return result as DeductionSummary;
      })
      .then((result) => {
        if (!active) return;
        setDeductions(result);
        const initialGross = result.customGrossSalary ?? result.highestGrossSalary;
        setGrossSalaryInput(initialGross === null ? "" : String(initialGross));
        setSavedGrossSalary(result.customGrossSalary);
      })
      .catch((cause) => { if (active) setDeductionError(cause instanceof Error ? cause.message : "Unable to calculate deductions."); })
      .finally(() => { if (active) setDeductionLoading(false); });
    return () => { active = false; };
  }, [periodId]);

  const money = (value: number | null) => value === null ? "—" : new Intl.NumberFormat("en-PK", { style: "currency", currency: "PKR", maximumFractionDigits: 2 }).format(value);
  const salaryDays = (value: number | null) => value === null ? "—" : `${new Intl.NumberFormat("en-PK", { maximumFractionDigits: 2 }).format(value)} days`;
  function printPayslip() {
    const frameWindow = frameRef.current?.contentWindow;
    if (!frameWindow) return;
    frameWindow.focus();
    frameWindow.print();
  }

  async function saveGrossSalary() {
    if (effectiveGrossSalary === null) return;
    setSavingGrossSalary(true); setGrossSalaryMessage("");
    try {
      const response = await fetch("/api/payroll/gross-salary", { method: "POST", headers: { "Content-Type": "application/json", "x-csrf-token": csrf }, body: JSON.stringify({ periodId, grossSalary: effectiveGrossSalary }) });
      const result = await readJsonResponse(response);
      if (!response.ok || !result.ok) throw new Error(result.message || "Unable to save gross salary.");
      setSavedGrossSalary(effectiveGrossSalary);
      setGrossSalaryMessage("Edited gross salary saved for this payroll period.");
    } catch (cause) {
      setGrossSalaryMessage(cause instanceof Error ? cause.message : "Unable to save gross salary.");
    } finally { setSavingGrossSalary(false); }
  }

  async function resetGrossSalary() {
    if (!deductions?.highestGrossSalary) return;
    setSavingGrossSalary(true); setGrossSalaryMessage("");
    try {
      const response = await fetch(`/api/payroll/gross-salary?periodId=${encodeURIComponent(periodId)}`, { method: "DELETE", headers: { "x-csrf-token": csrf } });
      const result = await readJsonResponse(response);
      if (!response.ok || !result.ok) throw new Error(result.message || "Unable to reset gross salary.");
      setGrossSalaryInput(String(deductions.highestGrossSalary));
      setSavedGrossSalary(null);
      setGrossSalaryMessage("System highest gross salary restored.");
    } catch (cause) {
      setGrossSalaryMessage(cause instanceof Error ? cause.message : "Unable to reset gross salary.");
    } finally { setSavingGrossSalary(false); }
  }

  if (!periodId) return <Card className="rounded-3xl"><CardContent className="p-8 text-center"><p className="text-muted-foreground">Select a payroll period first.</p><Button asChild className="mt-4"><Link href="/payroll">Back to payroll</Link></Button></CardContent></Card>;

  const source = `/api/payroll/payslip?periodId=${encodeURIComponent(periodId)}`;
  const deductionAmount = (key: string) => deductions?.deductions.find((item) => item.key === key)?.amount ?? null;
  const specialDeductions = [
    { key: "food", label: "Food allowance cut", description: "Food/meal allowance deduction", classes: "border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-900 dark:bg-orange-950/30 dark:text-orange-300" },
    { key: "tax", label: "Income tax cut", description: "Tax deduction", classes: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300" },
    { key: "eobi", label: "EOBI cut", description: "EOBI deduction", classes: "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-900 dark:bg-violet-950/30 dark:text-violet-300" },
  ].flatMap((item) => {
    const value = deductionAmount(item.key);
    return value === null ? [] : [{ ...item, value }];
  });
  const enteredGrossSalary = grossSalaryInput.trim() === "" ? null : Number(grossSalaryInput);
  const effectiveGrossSalary = enteredGrossSalary !== null && Number.isFinite(enteredGrossSalary) && enteredGrossSalary >= 0
    ? enteredGrossSalary
    : deductions?.highestGrossSalary ?? null;
  const totalDeductions = deductions?.explicitTotalDeductions ?? null;
  const calculatedTotalDeduction = effectiveGrossSalary !== null && deductions?.netSalary !== null && deductions?.netSalary !== undefined
    ? Math.max(0, effectiveGrossSalary - deductions.netSalary)
    : null;
  const specialDeductionTotal = specialDeductions.reduce((sum, item) => sum + item.value, 0);
  const calculatedOtherDeduction = calculatedTotalDeduction === null ? null : Math.max(0, calculatedTotalDeduction - specialDeductionTotal);
  const perDaySalary = effectiveGrossSalary !== null && effectiveGrossSalary > 0 && deductions?.payrollPeriodDays
    ? effectiveGrossSalary / deductions.payrollPeriodDays
    : null;
  const grossSalaryEdited = deductions?.highestGrossSalary !== null && effectiveGrossSalary !== deductions?.highestGrossSalary;
  const grossSalaryDirty = effectiveGrossSalary !== null && effectiveGrossSalary !== (savedGrossSalary ?? deductions?.highestGrossSalary);
  const attendanceDeductionAmount = deductions && perDaySalary !== null ? deductions.attendanceDeductedDays * perDaySalary : null;
  const attendanceDeductionDifference = calculatedOtherDeduction === null || attendanceDeductionAmount === null ? null : calculatedOtherDeduction - attendanceDeductionAmount;
  const attendanceMatchStatus = !deductions?.attendanceAnalysis.recordsAvailable || attendanceDeductionDifference === null
    ? "unavailable"
    : Math.abs(attendanceDeductionDifference) <= 1 ? "matched" : "difference";
  const otherDeductions = deductions?.deductions.filter((item) => !["food", "tax", "eobi"].includes(item.key)) ?? [];
  return <Card className="min-w-0 overflow-hidden rounded-2xl sm:rounded-3xl">
    <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4 border-b">
      <div className="min-w-0"><CardDescription className="break-all">Payroll period · ID {periodId}</CardDescription><CardTitle className="mt-1 flex items-center gap-2"><FileText className="h-5 w-5 shrink-0 text-primary" />Payslip</CardTitle></div>
      <div className="flex w-full flex-col gap-2 min-[420px]:w-auto min-[420px]:flex-row">
        <Button type="button" onClick={printPayslip} disabled={!loaded} className="w-full min-[420px]:w-auto" aria-label="Print payslip or save it as PDF">{loaded ? <Download className="h-4 w-4" /> : <Loader2 className="h-4 w-4 animate-spin" />}{loaded ? "Download / Save as PDF" : "Loading payslip…"}</Button>
        <Button asChild variant="outline" className="w-full min-[420px]:w-auto"><Link href="/payroll"><ArrowLeft className="h-4 w-4" />All periods</Link></Button>
      </div>
    </CardHeader>
    <CardContent className="space-y-3 p-2 sm:p-5">
      <section className="rounded-2xl border bg-muted/10 p-4 sm:p-5">
        <div className="flex items-center gap-2"><Calculator className="h-5 w-5 text-primary" /><h3 className="font-semibold">Payslip deduction summary</h3></div>
        {deductionLoading ? <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Reading deduction data from the payslip…</p> : deductionError ? <p className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{deductionError}</p> : deductions ? <div className="mt-4 space-y-4">
          <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">Official values below are read directly from the received payslip. Attendance estimates do not change them.</p>
          <div className="grid gap-3 sm:grid-cols-3">{deductions.periodGrossSalary !== null && <div className="rounded-xl border bg-card p-3"><p className="text-xs text-muted-foreground">Payslip gross salary</p><p className="mt-1 font-bold tabular-nums">{money(deductions.periodGrossSalary)}</p></div>}{totalDeductions !== null && <div className="rounded-xl border bg-card p-3"><p className="text-xs text-muted-foreground">Payslip total deductions</p><p className="mt-1 font-bold tabular-nums text-red-700 dark:text-red-300">{money(totalDeductions)}</p></div>}{deductions.netSalary !== null && <div className="rounded-xl border bg-card p-3"><p className="text-xs text-muted-foreground">Payslip net salary</p><p className="mt-1 font-bold tabular-nums text-emerald-700 dark:text-emerald-300">{money(deductions.netSalary)}</p></div>}</div>
          {specialDeductions.length > 0 && <div><p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Separate deduction breakdown</p><div className="grid gap-3 sm:grid-cols-3">{specialDeductions.map((item) => <div key={item.key} className={`rounded-xl border p-3 ${item.classes}`}><p className="text-xs text-muted-foreground">{item.label}</p><p className="mt-1 font-bold tabular-nums">{money(item.value)}</p><p className="mt-1 text-[11px] text-muted-foreground">{item.description}</p></div>)}</div></div>}
          {deductions.highestGrossSalary !== null && <div className="space-y-3 rounded-2xl border border-cyan-200 bg-cyan-50/60 p-3 dark:border-cyan-900 dark:bg-cyan-950/20 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-semibold text-cyan-800 dark:text-cyan-200">Easy salary &amp; attendance calculation</p><p className="mt-1 text-xs text-muted-foreground">All payroll periods are scanned for the default highest gross. Attendance uses the selected 26th–25th cycle.</p></div><span className={`rounded-full border px-3 py-1 text-xs font-bold ${attendanceMatchStatus === "matched" ? "border-emerald-300 bg-emerald-100 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300" : attendanceMatchStatus === "difference" ? "border-red-300 bg-red-100 text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-300" : "border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"}`}>{attendanceMatchStatus === "matched" ? "Matched" : attendanceMatchStatus === "difference" ? "Difference found" : "Attendance data unavailable"}</span></div>
            <div className="grid gap-2 sm:grid-cols-3">
              <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 dark:border-blue-900 dark:bg-blue-950/30"><p className="text-xs text-muted-foreground">System highest gross (default)</p><p className="mt-1 font-bold tabular-nums text-blue-700 dark:text-blue-300">{money(deductions.highestGrossSalary)}</p><p className="mt-1 text-[11px] text-muted-foreground">Fetched from {deductions.grossPeriodCount} of {deductions.scannedPeriodCount} payroll periods</p></div>
              <div className="rounded-xl border bg-card p-3"><p className="text-xs text-muted-foreground">Attendance payroll period</p><p className="mt-1 font-bold tabular-nums">{deductions.payrollPeriodDays} days</p><p className="mt-1 text-[11px] text-muted-foreground">{deductions.periodFromDate && deductions.periodToDate ? `${deductions.periodFromDate} to ${deductions.periodToDate}` : "26th to next month 25th"}</p></div>
              <div className="rounded-xl border bg-card p-3"><p className="text-xs text-muted-foreground">Per-day salary</p><p className="mt-1 font-bold tabular-nums">{money(perDaySalary)}</p><p className="mt-1 text-[11px] text-muted-foreground">Current gross ÷ {deductions.payrollPeriodDays} payroll days</p></div>
            </div>
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 dark:border-blue-900 dark:bg-blue-950/30"><label htmlFor="highest-gross-salary" className="text-xs text-muted-foreground">Gross used for calculation (editable)</label><div className="mt-1 flex items-center gap-2"><Input id="highest-gross-salary" type="number" min="0" step="0.01" inputMode="decimal" value={grossSalaryInput} onChange={(event) => { setGrossSalaryInput(event.target.value); setGrossSalaryMessage(""); }} className="h-9 border-blue-300 bg-white font-bold tabular-nums text-blue-700 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300" aria-describedby="highest-gross-help" /><Button type="button" size="icon" className="h-9 w-9 shrink-0" disabled={!grossSalaryDirty || savingGrossSalary} onClick={() => void saveGrossSalary()} aria-label="Save calculation gross salary">{savingGrossSalary ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}</Button>{grossSalaryEdited && <Button type="button" variant="outline" size="icon" className="h-9 w-9 shrink-0" disabled={savingGrossSalary} onClick={() => void resetGrossSalary()} aria-label="Reset to system highest gross salary"><RotateCcw className="h-4 w-4" /></Button>}</div><p id="highest-gross-help" className="mt-1 text-[11px] text-muted-foreground">Starts with the system highest gross. Edit only when needed; reset restores {money(deductions.highestGrossSalary)}.{savedGrossSalary !== null ? " A custom value is saved for this period." : ""}</p>{grossSalaryMessage && <p className="mt-1 text-[11px] font-medium text-blue-700 dark:text-blue-300">{grossSalaryMessage}</p>}</div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5"><div className="rounded-xl border bg-card p-3"><p className="text-xs text-muted-foreground">Calculated total deduction</p><p className="mt-1 font-bold tabular-nums text-red-700 dark:text-red-300">{money(calculatedTotalDeduction)}</p><p className="mt-1 text-[11px] text-muted-foreground">Highest gross − Payslip net</p></div><div className="rounded-xl border bg-card p-3"><p className="text-xs text-muted-foreground">After Food, Tax &amp; EOBI</p><p className="mt-1 font-bold tabular-nums text-red-700 dark:text-red-300">{money(calculatedOtherDeduction)}</p></div><div className="rounded-xl border bg-card p-3"><p className="text-xs text-muted-foreground">Attendance pay-cut days</p><p className="mt-1 font-bold tabular-nums">{salaryDays(deductions.attendanceDeductedDays)}</p><p className="mt-1 text-[11px] text-muted-foreground">Explicit {deductions.attendanceAnalysis.explicitDays} + additional late-rule {deductions.attendanceAnalysis.additionalLatePenaltyDays}</p></div><div className="rounded-xl border bg-card p-3"><p className="text-xs text-muted-foreground">Estimated attendance deduction</p><p className="mt-1 font-bold tabular-nums">{money(attendanceDeductionAmount)}</p></div><div className="rounded-xl border bg-card p-3"><p className="text-xs text-muted-foreground">Remaining difference</p><p className="mt-1 font-bold tabular-nums">{money(attendanceDeductionDifference)}</p><p className="mt-1 text-[11px] text-muted-foreground">May be Advance, Loan or other cut</p></div></div>
            {deductions.attendanceAnalysis.explicitDates.length > 0 && <div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Exact explicit pay-cut dates</p><div className="mt-2 flex flex-wrap gap-2">{deductions.attendanceAnalysis.explicitDates.map((item, index) => <span key={`${item.date}-${index}`} className="rounded-lg border bg-card px-2.5 py-1 text-xs font-medium">{item.date} · {item.days} day{item.days === 1 ? "" : "s"}</span>)}</div></div>}
            {deductions.attendanceAnalysis.lateDates.length > 0 && <div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Late dates · after {deductions.attendanceAnalysis.lateTime}</p><div className="mt-2 flex flex-wrap gap-2">{deductions.attendanceAnalysis.lateDates.map((date) => <span key={date} className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">{date}</span>)}</div></div>}
            {deductions.attendanceAnalysis.latePenaltyGroups.length > 0 && <div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">3 late arrivals = 1 salary-day cut</p><div className="mt-2 grid gap-2 sm:grid-cols-2">{deductions.attendanceAnalysis.latePenaltyGroups.map((group, index) => <div key={group.join("-")} className="rounded-xl border bg-card p-3 text-xs"><p className="font-semibold">Late penalty {index + 1} · 1 day</p><p className="mt-1 text-muted-foreground">{group.join(" + ")}</p></div>)}</div></div>}
            <p className="text-xs text-muted-foreground">Calculated total = Highest Gross − Payslip Net. Food, Tax and EOBI are then removed before comparing the remainder with the attendance estimate. A late penalty already present as an explicit pay-cut is not added twice.</p>
          </div>}
          {otherDeductions.length > 0 ? <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{otherDeductions.map((item) => <div key={item.key} className="flex items-center justify-between gap-3 rounded-xl border bg-card px-3 py-2 text-sm"><span className="text-muted-foreground">{item.label}</span><span className="font-semibold tabular-nums">{money(item.amount)}</span></div>)}</div> : deductions.deductions.length === 0 ? <p className="text-xs text-muted-foreground">No individual deduction fields were found in this payslip.</p> : null}
          {deductions.totalSource === "gross-minus-net" && <p className="text-xs text-muted-foreground">This payslip did not contain an explicit Total Deductions field, so no calculated total is shown as an official payslip value.</p>}
        </div> : null}
      </section>
      <p className="px-2 text-xs text-muted-foreground">Select “Save as PDF” in the browser print dialog to download the displayed payslip as a PDF. Payslips are provided as HTML, so the browser creates the PDF.</p>
      <iframe ref={frameRef} title={`Payslip for period ${periodId}`} src={source} onLoad={() => setLoaded(true)} className="h-[72svh] min-h-[420px] w-full rounded-lg border bg-white sm:h-[78vh] sm:min-h-[600px] sm:rounded-xl" sandbox="allow-same-origin allow-modals" />
    </CardContent>
  </Card>;
}
