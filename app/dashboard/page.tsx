import { redirect } from "next/navigation";
import { DashboardClient } from "@/components/dashboard-client";
import { readSession } from "@/lib/session";
export default async function DashboardPage() { const session = await readSession(); if (!session) redirect("/login"); const canViewLoginAudit = session.email.trim().toLowerCase() === "asifaman0939@gmail.com"; return <DashboardClient email={session.email} name={session.name} employeeId={session.employeeId ?? null} csrf={session.csrf} initialState={session.attendanceState} checkedInAt={session.checkedInAt} canViewLoginAudit={canViewLoginAudit} canViewPrivatePayroll={canViewLoginAudit} />; }
