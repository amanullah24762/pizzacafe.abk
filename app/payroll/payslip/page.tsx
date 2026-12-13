import { redirect } from "next/navigation";
import { EmployeeNav } from "@/components/employee-nav";
import { PayslipViewer } from "@/components/payslip-viewer";
import { PrivateFeatureGate } from "@/components/private-feature-gate";
import { readSession } from "@/lib/session";
import { isPrivateFeatureOwner } from "@/lib/private-feature-gate";

export default async function PayslipPage({ searchParams }: { searchParams: Promise<{ periodId?: string }> }) {
  const session = await readSession();
  if (!session) redirect("/login");
  const { periodId = "" } = await searchParams;
  const viewer = <PayslipViewer periodId={periodId} csrf={session.csrf} />;
  return <div className="min-h-screen overflow-x-hidden bg-slate-50 dark:bg-slate-950"><EmployeeNav csrf={session.csrf} /><main className="mx-auto max-w-7xl space-y-4 px-3 py-4 sm:space-y-6 sm:px-6 sm:py-7 lg:px-8">{isPrivateFeatureOwner(session.email) ? <PrivateFeatureGate title="Personal payslip is locked" description="Press Dangerous View and enter the private feature password to open your personal payslip.">{viewer}</PrivateFeatureGate> : viewer}</main></div>;
}
