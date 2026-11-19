import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getPayslip, getProfile } from "@/lib/quickcheck";
import { readSession } from "@/lib/session";
import { quickCheckEnv } from "@/lib/env";
import { hasPrivateFeatureUnlock, isPrivateFeatureOwner } from "@/lib/private-feature-gate";

function withQuickCheckBase(html: string, applicationOrigin: string) {
  const baseUrl = `${quickCheckEnv().QUICKCHECK_BASE_URL.replace(/\/$/, "")}/`;
  const baseTag = `<base href="${baseUrl.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}">`;
  const proxySource = (source: string) => {
    if (/^(?:data:|blob:|cid:)/i.test(source)) return source;
    return `${applicationOrigin}/api/payroll/asset?url=${encodeURIComponent(source)}`;
  };
  const proxiedImages = html.replace(/(<img\b[^>]*?\bsrc\s*=\s*)(["'])([^"']+)\2/gi, (_match, prefix: string, quote: string, source: string) => `${prefix}${quote}${proxySource(source)}${quote}`);
  const proxiedSourceSets = proxiedImages.replace(/(\bsrcset\s*=\s*)(["'])([^"']+)\2/gi, (_match, prefix: string, quote: string, sources: string) => {
    const rewritten = sources.split(",").map((item) => {
      const [source, descriptor] = item.trim().split(/\s+/, 2);
      return `${proxySource(source)}${descriptor ? ` ${descriptor}` : ""}`;
    }).join(", ");
    return `${prefix}${quote}${rewritten}${quote}`;
  });
  const proxied = proxiedSourceSets.replace(/url\(\s*(["']?)(?!data:|blob:)([^)'"\s]+)\1\s*\)/gi, (_match, quote: string, source: string) => `url(${quote}${proxySource(source)}${quote})`);
  return /<head(?:\s[^>]*)?>/i.test(proxied) ? proxied.replace(/<head(?:\s[^>]*)?>/i, (head) => `${head}${baseTag}`) : `${baseTag}${proxied}`;
}

export async function GET(request: NextRequest) {
  const session = await readSession();
  if (!session) return NextResponse.json({ ok: false, message: "Session expired." }, { status: 401 });
  const periodId = z.string().min(1).max(128).safeParse(request.nextUrl.searchParams.get("periodId"));
  if (!periodId.success) return NextResponse.json({ ok: false, message: "A payroll period is required." }, { status: 400 });
  try {
    let employeeId = session.employeeId;
    if (isPrivateFeatureOwner(session.email)) {
      if (!(await hasPrivateFeatureUnlock(session.csrf))) return NextResponse.json({ ok: false, message: "Private feature password required." }, { status: 401, headers: { "Cache-Control": "no-store" } });
      const profile = await getProfile(session.token);
      const profileEmail = profile?.EmployeeEmail ?? profile?.employeeEmail ?? profile?.Email ?? profile?.email ?? profile?.EmailAddress ?? profile?.OfficialEmail;
      const profileId = profile?.EmployeeId ?? profile?.employeeId ?? profile?.Id ?? profile?.id;
      if (typeof profileEmail !== "string" || profileEmail.trim().toLowerCase() !== "asifaman0939@gmail.com") {
        return NextResponse.json({ ok: false, message: "Unable to verify payslip ownership." }, { status: 403, headers: { "Cache-Control": "no-store" } });
      }
      if ((typeof profileId === "string" || typeof profileId === "number") && employeeId && String(profileId) !== employeeId) {
        return NextResponse.json({ ok: false, message: "Payslip ownership verification failed." }, { status: 403, headers: { "Cache-Control": "no-store" } });
      }
      if (!employeeId && (typeof profileId === "string" || typeof profileId === "number")) employeeId = String(profileId);
    }
    if (!employeeId) {
      const profile = await getProfile(session.token);
      const profileId = profile?.EmployeeId ?? profile?.employeeId ?? profile?.Id ?? profile?.id;
      if (typeof profileId === "string" || typeof profileId === "number") employeeId = String(profileId);
    }
    if (!employeeId) return NextResponse.json({ ok: false, message: "The employee ID is missing from the QuickCheck profile." }, { status: 400 });
    const html = withQuickCheckBase(await getPayslip(session.token, periodId.data, employeeId), request.nextUrl.origin);
    const quickCheckOrigin = new URL(quickCheckEnv().QUICKCHECK_BASE_URL).origin;
    return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": `sandbox allow-same-origin; default-src 'none'; img-src 'self' https: http: data: blob:; style-src 'unsafe-inline' https: http:; font-src https: http: data:; base-uri ${quickCheckOrigin}`, "X-Content-Type-Options": "nosniff" } });
  } catch (error) {
    return NextResponse.json({ ok: false, message: error instanceof Error ? error.message : "Unable to load payslip." }, { status: 502 });
  }
}
