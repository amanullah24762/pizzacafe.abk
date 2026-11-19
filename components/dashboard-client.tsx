"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, UserRound, WalletCards } from "lucide-react";
import { AttendanceHistory } from "./attendance-history";
import { BranchAttendance } from "./branch-attendance";
import { EmployeeNav } from "./employee-nav";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LoginAudit } from "@/components/login-audit";
import { PrivateFeatureGate } from "@/components/private-feature-gate";

export function DashboardClient({ email, name, employeeId, csrf, initialState, checkedInAt, canViewLoginAudit = false, canViewPrivatePayroll = false }: { email: string; name: string | null; employeeId: string | null; csrf: string; initialState: "not_checked_in" | "checked_in" | "checked_out"; checkedInAt?: string; canViewLoginAudit?: boolean; canViewPrivatePayroll?: boolean }) {
  const [clock, setClock] = useState<Date | null>(null);
  useEffect(() => { setClock(new Date()); const timer = window.setInterval(() => setClock(new Date()), 1000); return () => window.clearInterval(timer); }, []);
  const displayName = name || email.split("@")[0];
  const employeeKey = employeeId || email;
  return <div className="min-h-screen overflow-x-hidden bg-slate-50 dark:bg-slate-950"><EmployeeNav csrf={csrf} /><main className="mx-auto max-w-7xl space-y-4 px-3 py-4 sm:space-y-6 sm:px-6 sm:py-7 lg:px-8">
    <section className="grid min-w-0 gap-5 rounded-2xl border bg-card p-5 shadow-sm sm:rounded-3xl sm:p-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center"><div className="min-w-0"><p className="text-sm font-semibold text-primary">Employee dashboard</p><h1 className="mt-2 break-words text-2xl font-bold tracking-tight sm:text-3xl">Welcome, {displayName}</h1><p className="mt-2 break-words text-sm text-muted-foreground">{email}{employeeId ? ` · Employee ID ${employeeId}` : ""}</p></div><div className="min-w-0 rounded-2xl border bg-muted/30 px-4 py-4 sm:px-5 lg:text-right"><p className="text-sm text-muted-foreground">{clock ? clock.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }) : "—"}</p><p className="mt-1 truncate font-mono text-2xl font-bold sm:text-3xl">{clock ? clock.toLocaleTimeString() : "--:--:--"}</p></div></section>
    <AttendanceHistory summaryOnly />
    <BranchAttendance csrf={csrf} employeeKey={employeeKey} initialState={initialState} checkedInAt={checkedInAt} />
    <div className="grid gap-4 md:grid-cols-3"><QuickLink href="/attendance" icon={<CalendarDays className="h-5 w-5" />} title="Attendance details" text="Monthly records, status summary, and attendance history." />{canViewPrivatePayroll ? <PrivateFeatureGate title="Payroll & payslips are locked" description="Enter the private feature password to open your payroll periods and personal payslips."><QuickLink href="/payroll" icon={<WalletCards className="h-5 w-5" />} title="Payroll & payslips" text="Open this month’s payslip and browse previous periods." /></PrivateFeatureGate> : <QuickLink href="/payroll" icon={<WalletCards className="h-5 w-5" />} title="Payroll & payslips" text="Open this month’s payslip and browse previous periods." />}<QuickLink href="/profile" icon={<UserRound className="h-5 w-5" />} title="Full profile" text="View the employee information returned by QuickCheck." /></div>
    {canViewLoginAudit && <LoginAudit />}
    <p className="text-xs text-muted-foreground">{checkedInAt ? `Last check-in confirmed at ${new Date(checkedInAt).toLocaleTimeString()}.` : "Attendance details refresh after each confirmed action."}</p>
  </main></div>;
}

function QuickLink({ href, icon, title, text }: { href: "/attendance" | "/payroll" | "/profile"; icon: ReactNode; title: string; text: string }) {
  return <Link href={href} className="group"><Card className="h-full rounded-2xl transition hover:-translate-y-0.5 hover:shadow-md"><CardHeader><CardDescription className="flex items-center justify-between"><span className="rounded-xl bg-primary/10 p-2 text-primary">{icon}</span><ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" /></CardDescription><CardTitle className="text-lg">{title}</CardTitle></CardHeader><CardContent className="text-sm text-muted-foreground">{text}</CardContent></Card></Link>;
}
