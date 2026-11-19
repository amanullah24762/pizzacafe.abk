"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ArrowLeft, Download, FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PrivateFeatureGate } from "@/components/private-feature-gate";

export function PayslipViewer({ periodId, protectedOwner = false }: { periodId: string; protectedOwner?: boolean }) {
  const content = <PayslipContent periodId={periodId} />;
  return protectedOwner
    ? <PrivateFeatureGate title="Personal payslip is locked" description="Verify the separate private features password to view your personal payslip.">{content}</PrivateFeatureGate>
    : content;
}

function PayslipContent({ periodId }: { periodId: string }) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [loaded, setLoaded] = useState(false);
  function printPayslip() {
    const frameWindow = frameRef.current?.contentWindow;
    if (!frameWindow) return;
    frameWindow.focus();
    frameWindow.print();
  }

  if (!periodId) return <Card className="rounded-3xl"><CardContent className="p-8 text-center"><p className="text-muted-foreground">Select a payroll period first.</p><Button asChild className="mt-4"><Link href="/payroll">Back to payroll</Link></Button></CardContent></Card>;

  const source = `/api/payroll/payslip?periodId=${encodeURIComponent(periodId)}`;
  return <Card className="min-w-0 overflow-hidden rounded-2xl sm:rounded-3xl">
    <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4 border-b">
      <div className="min-w-0"><CardDescription className="break-all">Payroll period · ID {periodId}</CardDescription><CardTitle className="mt-1 flex items-center gap-2"><FileText className="h-5 w-5 shrink-0 text-primary" />Payslip</CardTitle></div>
      <div className="flex w-full flex-col gap-2 min-[420px]:w-auto min-[420px]:flex-row">
        <Button type="button" onClick={printPayslip} disabled={!loaded} className="w-full min-[420px]:w-auto" aria-label="Print payslip or save it as PDF">{loaded ? <Download className="h-4 w-4" /> : <Loader2 className="h-4 w-4 animate-spin" />}{loaded ? "Download / Save as PDF" : "Loading payslip…"}</Button>
        <Button asChild variant="outline" className="w-full min-[420px]:w-auto"><Link href="/payroll"><ArrowLeft className="h-4 w-4" />All periods</Link></Button>
      </div>
    </CardHeader>
    <CardContent className="space-y-3 p-2 sm:p-5">
      <p className="px-2 text-xs text-muted-foreground">Select “Save as PDF” in the browser print dialog to download the displayed payslip as a PDF. QuickCheck currently supplies the payslip as HTML, so the browser creates the PDF.</p>
      <iframe ref={frameRef} title={`Payslip for period ${periodId}`} src={source} onLoad={() => setLoaded(true)} className="h-[72svh] min-h-[420px] w-full rounded-lg border bg-white sm:h-[78vh] sm:min-h-[600px] sm:rounded-xl" sandbox="allow-same-origin allow-modals" />
    </CardContent>
  </Card>;
}
