import { redirect } from "next/navigation";
import { EmployeeNav } from "@/components/employee-nav";
import { ProfileDetails } from "@/components/profile-details";
import { readSession } from "@/lib/session";

export default async function ProfilePage() {
  const session = await readSession();
  if (!session) redirect("/login");
  return <div className="min-h-screen overflow-x-hidden bg-slate-50 dark:bg-slate-950"><EmployeeNav csrf={session.csrf} /><main className="mx-auto max-w-5xl space-y-4 px-3 py-4 sm:space-y-6 sm:px-6 sm:py-7 lg:px-8"><ProfileDetails fallbackEmail={session.email} fallbackName={session.name} fallbackEmployeeId={session.employeeId} /></main></div>;
}
