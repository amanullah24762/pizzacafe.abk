import { NextResponse } from "next/server";
import { getRecentLoginActivity, isAuthorizedLoginActivityViewer } from "@/lib/login-activity-store";
import { readSession } from "@/lib/session";
import { hasPrivateFeatureUnlock, isPrivateFeatureOwner } from "@/lib/private-feature-gate";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await readSession();
  if (!session) return NextResponse.json({ ok: false, message: "Authentication required." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  if (!isAuthorizedLoginActivityViewer(session.email) || !isPrivateFeatureOwner(session.email)) return NextResponse.json({ ok: false, message: "You are not authorized to view login activity." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  if (!(await hasPrivateFeatureUnlock(session.csrf))) return NextResponse.json({ ok: false, message: "Private feature password required." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  try {
    const records = await getRecentLoginActivity();
    return NextResponse.json({ ok: true, records }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ ok: false, message: "Unable to load centralized login activity." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
