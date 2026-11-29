import { redirect } from "next/navigation";
import { EmployeeNav } from "@/components/employee-nav";
import { PayrollOverview } from "@/components/payroll-overview";
import { readSession } from "@/lib/session";
import { isPrivateFeatureOwner } from "@/lib/private-feature-gate";

export default async function PayrollPage() {
  const session = await readSession();
  if (!session) redirect("/login");
  return <div className="min-h-screen overflow-x-hidden bg-slate-50 dark:bg-slate-950"><EmployeeNav csrf={session.csrf} /><main className="mx-auto max-w-6xl space-y-4 px-3 py-4 sm:space-y-6 sm:px-6 sm:py-7 lg:px-8"><PayrollOverview protectedOwner={isPrivateFeatureOwner(session.email)} /></main></div>;
}
