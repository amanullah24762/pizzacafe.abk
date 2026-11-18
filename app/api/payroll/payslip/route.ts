import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getPayslip } from "@/lib/quickcheck";
import { readSession } from "@/lib/session";
import { quickCheckEnv } from "@/lib/env";

function withQuickCheckBase(html: string) {
  const baseUrl = `${quickCheckEnv().QUICKCHECK_BASE_URL.replace(/\/$/, "")}/`;
  const baseTag = `<base href="${baseUrl.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}">`;
  return /<head(?:\s[^>]*)?>/i.test(html) ? html.replace(/<head(?:\s[^>]*)?>/i, (head) => `${head}${baseTag}`) : `${baseTag}${html}`;
}

export async function GET(request: NextRequest) {
  const session = await readSession();
  if (!session) return NextResponse.json({ ok: false, message: "Session expired." }, { status: 401 });
  const periodId = z.string().min(1).max(128).safeParse(request.nextUrl.searchParams.get("periodId"));
  if (!periodId.success) return NextResponse.json({ ok: false, message: "A payroll period is required." }, { status: 400 });
  try {
    let employeeId = session.employeeId;
    if (!employeeId) {
      const { getProfile } = await import("@/lib/quickcheck");
      const profile = await getProfile(session.token);
      const profileId = profile?.EmployeeId ?? profile?.employeeId ?? profile?.Id ?? profile?.id;
      if (typeof profileId === "string" || typeof profileId === "number") employeeId = String(profileId);
    }
    if (!employeeId) return NextResponse.json({ ok: false, message: "The employee ID is missing from the QuickCheck profile." }, { status: 400 });
    const html = withQuickCheckBase(await getPayslip(session.token, periodId.data, employeeId));
    const quickCheckOrigin = new URL(quickCheckEnv().QUICKCHECK_BASE_URL).origin;
    return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": `sandbox; default-src 'none'; img-src https: http: data: blob:; style-src 'unsafe-inline' https: http:; font-src https: http: data:; base-uri ${quickCheckOrigin}`, "X-Content-Type-Options": "nosniff" } });
  } catch (error) {
    return NextResponse.json({ ok: false, message: error instanceof Error ? error.message : "Unable to load payslip." }, { status: 502 });
  }
}
