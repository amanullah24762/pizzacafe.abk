"use client";

import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function PayslipViewer({ periodId }: { periodId: string }) {
  if (!periodId) return <Card className="rounded-3xl"><CardContent className="p-8 text-center"><p className="text-muted-foreground">Select a payroll period first.</p><Button asChild className="mt-4"><Link href="/payroll">Back to payroll</Link></Button></CardContent></Card>;
  const source = `/api/payroll/payslip?periodId=${encodeURIComponent(periodId)}`;
  return <Card className="overflow-hidden rounded-3xl"><CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4 border-b"><div><CardDescription>Payroll period {periodId}</CardDescription><CardTitle className="mt-1 flex items-center gap-2"><FileText className="h-5 w-5 text-primary" />Payslip</CardTitle></div><Button asChild variant="outline"><Link href="/payroll"><ArrowLeft className="h-4 w-4" />All periods</Link></Button></CardHeader><CardContent className="p-3 sm:p-5"><iframe title={`Payslip for period ${periodId}`} src={source} className="h-[78vh] min-h-[600px] w-full rounded-xl border bg-white" sandbox="allow-same-origin" /></CardContent></Card>;
}
