import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { jsonError } from "@/lib/api-response";
import { deleteCustomGrossSalary, saveCustomGrossSalary } from "@/lib/payroll-settings-store";
import { hasSameOrigin } from "@/lib/security";
import { readSession, validCsrf } from "@/lib/session";

const schema = z.object({
  periodId: z.string().min(1).max(128),
  grossSalary: z.number().finite().min(0).max(1_000_000_000),
});
const periodSchema = z.string().min(1).max(128);

export async function POST(request: NextRequest) {
  const session = await readSession();
  if (!session) return jsonError("Session expired.", 401);
  if (!hasSameOrigin(request) || !validCsrf(session, request.headers.get("x-csrf-token"))) return jsonError("Invalid security token.", 403);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("Enter a valid gross salary.", 400);
  try {
    await saveCustomGrossSalary(session.email, parsed.data.periodId, parsed.data.grossSalary);
    return NextResponse.json({ ok: true, grossSalary: parsed.data.grossSalary });
  } catch {
    return jsonError("Unable to save gross salary. Check the Redis configuration.", 503);
  }
}

export async function DELETE(request: NextRequest) {
  const session = await readSession();
  if (!session) return jsonError("Session expired.", 401);
  if (!hasSameOrigin(request) || !validCsrf(session, request.headers.get("x-csrf-token"))) return jsonError("Invalid security token.", 403);
  const periodId = periodSchema.safeParse(request.nextUrl.searchParams.get("periodId"));
  if (!periodId.success) return jsonError("A payroll period is required.", 400);
  try {
    await deleteCustomGrossSalary(session.email, periodId.data);
    return NextResponse.json({ ok: true });
  } catch {
    return jsonError("Unable to reset gross salary. Check the Redis configuration.", 503);
  }
}
