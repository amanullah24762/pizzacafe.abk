import { redirect } from "next/navigation";
import { DashboardClient } from "@/components/dashboard-client";
import { readSession } from "@/lib/session";
import { getProfile, nameFromToken } from "@/lib/quickcheck";
import { getLatestLoginActivityForEmployee } from "@/lib/login-activity-store";

function findEmployeeName(value: unknown, depth = 0): string | null {
  if (depth > 5 || !value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const normalize = (key: string) => key.replace(/[^a-z0-9]/gi, "").toLowerCase();
  const fields = Object.entries(record);
  const preferred = ["employeename", "employeefullname", "fullname", "displayname", "name"];
  for (const wanted of preferred) {
    const candidate = fields.find(([key, field]) => normalize(key) === wanted && typeof field === "string" && field.trim());
    if (candidate) return (candidate[1] as string).trim();
  }
  for (const [, child] of fields) {
    const nestedName = findEmployeeName(child, depth + 1);
    if (nestedName) return nestedName;
  }
  return null;
}

export default async function DashboardPage() {
  const session = await readSession();
  if (!session) redirect("/login");
  const canViewLoginAudit = session.email.trim().toLowerCase() === "asifaman0939@gmail.com";
  let displayName = nameFromToken(session.token) ?? session.name;
  const recentLogin = await getLatestLoginActivityForEmployee(session.email).catch(() => null);
  try {
    const profile = await getProfile(session.token);
    displayName = findEmployeeName(profile) ?? displayName;
  } catch {
    // Keep the authenticated token name as a fallback when the profile service is unavailable.
  }
  return <DashboardClient email={session.email} name={displayName} employeeId={session.employeeId ?? null} csrf={session.csrf} deviceInfo={session.deviceInfo ?? recentLogin ?? undefined} initialState={session.attendanceState} checkedInAt={session.checkedInAt} canViewLoginAudit={canViewLoginAudit} canViewPrivatePayroll={canViewLoginAudit} />;
}
