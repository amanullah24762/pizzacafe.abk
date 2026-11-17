import { redirect } from "next/navigation";
import { BranchAttendance } from "@/components/branch-attendance";
import { EmployeeNav } from "@/components/employee-nav";
import { AttendanceHistory } from "@/components/attendance-history";
import { readSession } from "@/lib/session";

export default async function AttendancePage() {
  const session = await readSession();
  if (!session) redirect("/login");
  return <div className="min-h-screen bg-slate-50 dark:bg-slate-950"><EmployeeNav csrf={session.csrf} /><main className="mx-auto max-w-7xl space-y-6 px-4 py-7 sm:px-6 lg:px-8"><section><p className="text-sm font-semibold text-primary">Attendance</p><h1 className="mt-1 text-3xl font-bold">Attendance overview</h1><p className="mt-2 text-muted-foreground">Select your assigned branch, check in or out, and review monthly attendance summaries.</p></section><BranchAttendance csrf={session.csrf} employeeKey={session.employeeId || session.email} initialState={session.attendanceState} checkedInAt={session.checkedInAt} /><AttendanceHistory /></main></div>;
}
