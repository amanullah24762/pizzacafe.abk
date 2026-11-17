import { redirect } from "next/navigation";
import { EmployeeNav } from "@/components/employee-nav";
import { PayrollOverview } from "@/components/payroll-overview";
import { readSession } from "@/lib/session";

export default async function PayrollPage() {
  const session = await readSession();
  if (!session) redirect("/login");
  return <div className="min-h-screen bg-slate-50 dark:bg-slate-950"><EmployeeNav csrf={session.csrf} /><main className="mx-auto max-w-6xl space-y-6 px-4 py-7 sm:px-6 lg:px-8"><PayrollOverview /></main></div>;
}
