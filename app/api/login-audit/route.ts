import { NextResponse } from "next/server";
import { todaysLoginAudit } from "@/lib/login-audit";
import { readSession } from "@/lib/session";

const AUDIT_OWNER = "asifaman0939@gmail.com";

export async function GET() {
  const session = await readSession();
  if (!session) return NextResponse.json({ ok: false, message: "Session expired." }, { status: 401 });
  if (session.email.trim().toLowerCase() !== AUDIT_OWNER) return NextResponse.json({ ok: false, message: "You are not authorized to view login records." }, { status: 403 });
  return NextResponse.json({ ok: true, entries: todaysLoginAudit() }, { headers: { "Cache-Control": "private, no-store" } });
}

