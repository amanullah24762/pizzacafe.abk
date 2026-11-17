import { redirect } from "next/navigation";
import { EmployeeNav } from "@/components/employee-nav";
import { ProfileDetails } from "@/components/profile-details";
import { readSession } from "@/lib/session";

export default async function ProfilePage() {
  const session = await readSession();
  if (!session) redirect("/login");
  return <div className="min-h-screen bg-slate-50 dark:bg-slate-950"><EmployeeNav csrf={session.csrf} /><main className="mx-auto max-w-5xl space-y-6 px-4 py-7 sm:px-6 lg:px-8"><ProfileDetails fallbackEmail={session.email} fallbackName={session.name} fallbackEmployeeId={session.employeeId} /></main></div>;
}
