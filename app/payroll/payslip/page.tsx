import { redirect } from "next/navigation";
import { EmployeeNav } from "@/components/employee-nav";
import { PayslipViewer } from "@/components/payslip-viewer";
import { readSession } from "@/lib/session";

export default async function PayslipPage({ searchParams }: { searchParams: Promise<{ periodId?: string }> }) {
  const session = await readSession();
  if (!session) redirect("/login");
  const { periodId = "" } = await searchParams;
  return <div className="min-h-screen bg-slate-50 dark:bg-slate-950"><EmployeeNav csrf={session.csrf} /><main className="mx-auto max-w-7xl space-y-6 px-4 py-7 sm:px-6 lg:px-8"><PayslipViewer periodId={periodId} /></main></div>;
}
