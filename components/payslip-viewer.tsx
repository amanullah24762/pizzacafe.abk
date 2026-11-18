"use client";

import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function PayslipViewer({ periodId }: { periodId: string }) {
  if (!periodId) return <Card className="rounded-3xl"><CardContent className="p-8 text-center"><p className="text-muted-foreground">Select a payroll period first.</p><Button asChild className="mt-4"><Link href="/payroll">Back to payroll</Link></Button></CardContent></Card>;
  const source = `/api/payroll/payslip?periodId=${encodeURIComponent(periodId)}`;
  return <Card className="min-w-0 overflow-hidden rounded-2xl sm:rounded-3xl"><CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4 border-b"><div className="min-w-0"><CardDescription className="break-all">Payroll period {periodId}</CardDescription><CardTitle className="mt-1 flex items-center gap-2"><FileText className="h-5 w-5 shrink-0 text-primary" />Payslip</CardTitle></div><Button asChild variant="outline" className="w-full min-[380px]:w-auto"><Link href="/payroll"><ArrowLeft className="h-4 w-4" />All periods</Link></Button></CardHeader><CardContent className="p-2 sm:p-5"><iframe title={`Payslip for period ${periodId}`} src={source} className="h-[72svh] min-h-[420px] w-full rounded-lg border bg-white sm:h-[78vh] sm:min-h-[600px] sm:rounded-xl" sandbox="allow-same-origin" /></CardContent></Card>;
}
