"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Calculator, Download, FileText, Loader2, RotateCcw } from "lucide-react";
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
  specialDeductionTotal: number;
  otherDeductionTotal: number | null;
  deductedSalaryDays: number | null;
  salaryDayDetails: Array<{ key: string; label: string; amount: number; salaryDays: number | null }>;
};

export function PayslipViewer({ periodId, protectedOwner = false }: { periodId: string; protectedOwner?: boolean }) {
  const content = <PayslipContent periodId={periodId} />;
  return protectedOwner
    ? <PrivateFeatureGate title="Personal payslip is locked" description="Verify the separate private features password to view your personal payslip.">{content}</PrivateFeatureGate>
    : content;
}

function PayslipContent({ periodId }: { periodId: string }) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [deductions, setDeductions] = useState<DeductionSummary | null>(null);
  const [deductionLoading, setDeductionLoading] = useState(true);
  const [deductionError, setDeductionError] = useState("");
  const [grossSalaryInput, setGrossSalaryInput] = useState("");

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
        setGrossSalaryInput(result.highestGrossSalary === null ? "" : String(result.highestGrossSalary));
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
  const totalDeductions = effectiveGrossSalary !== null && deductions?.netSalary !== null && deductions?.netSalary !== undefined
    ? Math.max(0, effectiveGrossSalary - deductions.netSalary)
    : deductions?.totalDeductions ?? null;
  const specialDeductionTotal = specialDeductions.reduce((sum, item) => sum + item.value, 0);
  const remainingDeduction = totalDeductions === null ? null : Math.max(0, totalDeductions - specialDeductionTotal);
  const perDaySalary = effectiveGrossSalary !== null && effectiveGrossSalary > 0 && deductions?.payrollPeriodDays
    ? effectiveGrossSalary / deductions.payrollPeriodDays
    : null;
  const deductedSalaryDays = remainingDeduction !== null && perDaySalary ? remainingDeduction / perDaySalary : null;
  const salaryDayDetails = deductions?.deductions
    .filter((item) => !["food", "tax", "eobi"].includes(item.key))
    .map((item) => ({ ...item, salaryDays: perDaySalary ? item.amount / perDaySalary : null })) ?? [];
  const grossSalaryEdited = deductions?.highestGrossSalary !== null && effectiveGrossSalary !== deductions?.highestGrossSalary;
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
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{deductions.highestGrossSalary !== null && <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 dark:border-blue-900 dark:bg-blue-950/30"><label htmlFor="highest-gross-salary" className="text-xs text-muted-foreground">Highest gross salary (editable)</label><div className="mt-1 flex items-center gap-2"><Input id="highest-gross-salary" type="number" min="0" step="0.01" inputMode="decimal" value={grossSalaryInput} onChange={(event) => setGrossSalaryInput(event.target.value)} className="h-9 border-blue-300 bg-white font-bold tabular-nums text-blue-700 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300" aria-describedby="highest-gross-help" />{grossSalaryEdited && <Button type="button" variant="outline" size="icon" className="h-9 w-9 shrink-0" onClick={() => setGrossSalaryInput(String(deductions.highestGrossSalary))} aria-label="Reset highest gross salary"><RotateCcw className="h-4 w-4" /></Button>}</div><p id="highest-gross-help" className="mt-1 text-[11px] text-muted-foreground">Highest value from {deductions.grossPeriodCount} of {deductions.scannedPeriodCount} payroll periods{grossSalaryEdited ? "; calculations use your edited amount" : ""}.</p></div>}{deductions.periodGrossSalary !== null && <div className="rounded-xl border bg-card p-3"><p className="text-xs text-muted-foreground">Selected period gross</p><p className="mt-1 font-bold tabular-nums">{money(deductions.periodGrossSalary)}</p></div>}{totalDeductions !== null && <div className="rounded-xl border bg-card p-3"><p className="text-xs text-muted-foreground">Deduction from highest gross</p><p className="mt-1 font-bold tabular-nums text-red-700 dark:text-red-300">{money(totalDeductions)}</p></div>}{deductions.netSalary !== null && <div className="rounded-xl border bg-card p-3"><p className="text-xs text-muted-foreground">Selected period net salary</p><p className="mt-1 font-bold tabular-nums text-emerald-700 dark:text-emerald-300">{money(deductions.netSalary)}</p></div>}</div>
          {specialDeductions.length > 0 && <div><p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Separate deduction breakdown</p><div className="grid gap-3 sm:grid-cols-3">{specialDeductions.map((item) => <div key={item.key} className={`rounded-xl border p-3 ${item.classes}`}><p className="text-xs text-muted-foreground">{item.label}</p><p className="mt-1 font-bold tabular-nums">{money(item.value)}</p><p className="mt-1 text-[11px] text-muted-foreground">{item.description}</p></div>)}</div></div>}
          {remainingDeduction !== null && remainingDeduction > 0 && <div className="rounded-xl border border-red-200 bg-red-50 p-3 dark:border-red-900 dark:bg-red-950/30"><p className="text-xs text-muted-foreground">Other deduction after Food, Tax &amp; EOBI</p><p className="mt-1 font-bold tabular-nums text-red-700 dark:text-red-300">{money(remainingDeduction)}</p><p className="mt-1 text-[11px] text-muted-foreground">Total deduction − Food allowance cut − Income tax − EOBI</p></div>}
          {remainingDeduction !== null && remainingDeduction > 0 && perDaySalary !== null && <div className="space-y-3 rounded-2xl border border-red-200 bg-red-50/60 p-3 dark:border-red-900 dark:bg-red-950/20 sm:p-4">
            <div><p className="font-semibold text-red-800 dark:text-red-200">Salary-day deduction calculation</p><p className="mt-1 text-xs text-muted-foreground">Food, Income Tax and EOBI are excluded from this salary-days calculation.</p></div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border bg-card p-3"><p className="text-xs text-muted-foreground">Payroll period days (26th–25th)</p><p className="mt-1 font-bold tabular-nums">{deductions.payrollPeriodDays} days</p>{deductions.periodFromDate && deductions.periodToDate && <p className="mt-1 text-[11px] text-muted-foreground">{deductions.periodFromDate} to {deductions.periodToDate}</p>}</div>
              <div className="rounded-xl border bg-card p-3"><p className="text-xs text-muted-foreground">Per-day salary</p><p className="mt-1 font-bold tabular-nums">{money(perDaySalary)}</p><p className="mt-1 text-[11px] text-muted-foreground">Highest gross ÷ payroll period days</p></div>
              <div className="rounded-xl border bg-card p-3"><p className="text-xs text-muted-foreground">Other deductions</p><p className="mt-1 font-bold tabular-nums text-red-700 dark:text-red-300">{money(remainingDeduction)}</p><p className="mt-1 text-[11px] text-muted-foreground">After Food, Tax &amp; EOBI</p></div>
              <div className="rounded-xl border border-red-300 bg-red-100 p-3 dark:border-red-800 dark:bg-red-950/40"><p className="text-xs text-muted-foreground">Equivalent salary deducted</p><p className="mt-1 font-bold tabular-nums text-red-700 dark:text-red-300">{salaryDays(deductedSalaryDays)}</p><p className="mt-1 text-[11px] text-muted-foreground">Other deductions ÷ per-day salary</p></div>
            </div>
            {salaryDayDetails.length > 0 && <div><p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Available deduction details</p><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{salaryDayDetails.map((item) => <div key={item.key} className="rounded-xl border bg-card px-3 py-2 text-sm"><div className="flex items-center justify-between gap-3"><span className="text-muted-foreground">{item.label}</span><span className="font-semibold tabular-nums">{money(item.amount)}</span></div><p className="mt-1 text-right text-xs font-medium text-red-700 dark:text-red-300">Equivalent to {salaryDays(item.salaryDays)}</p></div>)}</div></div>}
            {deductions.payrollDaySource === "30-day-fallback" && <p className="text-xs text-amber-700 dark:text-amber-300">The payroll month could not be identified, so a standard 30-day salary divisor was used. Normal payroll periods run from the 26th through the 25th.</p>}
          </div>}
          {otherDeductions.length > 0 ? <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{otherDeductions.map((item) => <div key={item.key} className="flex items-center justify-between gap-3 rounded-xl border bg-card px-3 py-2 text-sm"><span className="text-muted-foreground">{item.label}</span><span className="font-semibold tabular-nums">{money(item.amount)}</span></div>)}</div> : deductions.deductions.length === 0 ? <p className="text-xs text-muted-foreground">No individual deduction fields were found in this payslip.</p> : null}
          {deductions.totalSource === "highest-gross-minus-net" && <p className="text-xs text-muted-foreground">Deduction is calculated as the {grossSalaryEdited ? "edited" : "highest"} Gross Salary − the selected period’s Net Salary.{deductions.payslipTotalDeductions !== null ? ` The selected payslip’s own deduction total is ${money(deductions.payslipTotalDeductions)}.` : ""}</p>}
          {deductions.totalSource === "gross-minus-net" && <p className="text-xs text-muted-foreground">Total deductions are calculated as Gross Salary − Net Salary because the payslip did not provide an explicit total.</p>}
        </div> : null}
      </section>
      <p className="px-2 text-xs text-muted-foreground">Select “Save as PDF” in the browser print dialog to download the displayed payslip as a PDF. Payslips are provided as HTML, so the browser creates the PDF.</p>
      <iframe ref={frameRef} title={`Payslip for period ${periodId}`} src={source} onLoad={() => setLoaded(true)} className="h-[72svh] min-h-[420px] w-full rounded-lg border bg-white sm:h-[78vh] sm:min-h-[600px] sm:rounded-xl" sandbox="allow-same-origin allow-modals" />
    </CardContent>
  </Card>;
}
