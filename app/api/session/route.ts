import { NextResponse } from "next/server";
import { readSession } from "@/lib/session";
export async function GET() { const session = await readSession(); if (!session) return NextResponse.json({ ok: false }, { status: 401 }); return NextResponse.json({ ok: true, employee: { email: session.email, name: session.name, employeeId: session.employeeId }, csrf: session.csrf, attendance: { state: session.attendanceState, date: session.attendanceDate ?? null, checkedInAt: session.checkedInAt ?? null, checkedOutAt: session.checkedOutAt ?? null } }); }
