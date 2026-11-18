import { redirect } from "next/navigation";
import { EmployeeNav } from "@/components/employee-nav";
import { PayslipViewer } from "@/components/payslip-viewer";
import { readSession } from "@/lib/session";

export default async function PayslipPage({ searchParams }: { searchParams: Promise<{ periodId?: string }> }) {
  const session = await readSession();
  if (!session) redirect("/login");
  const { periodId = "" } = await searchParams;
  return <div className="min-h-screen overflow-x-hidden bg-slate-50 dark:bg-slate-950"><EmployeeNav csrf={session.csrf} /><main className="mx-auto max-w-7xl space-y-4 px-3 py-4 sm:space-y-6 sm:px-6 sm:py-7 lg:px-8"><PayslipViewer periodId={periodId} /></main></div>;
}
