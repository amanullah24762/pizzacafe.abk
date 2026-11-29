import { cookies } from "next/headers";
import { EncryptJWT, jwtDecrypt } from "jose";
import { sessionEnv } from "@/lib/env";
import type { LoginDeviceMetadata } from "@/lib/login-device";

const COOKIE = "qc_session";
const MAX_AGE = 60 * 60 * 8;

export type AttendanceState = "not_checked_in" | "checked_in" | "checked_out";
export type Session = {
  email: string;
  name: string | null;
  employeeId: string | null;
  token: string;
  csrf: string;
  deviceInfo?: LoginDeviceMetadata;
  attendanceState: AttendanceState;
  attendanceDate?: string;
  checkedInAt?: string;
  checkedOutAt?: string;
};

async function encryptionKey() {
  const material = new TextEncoder().encode(sessionEnv().SESSION_SECRET);
  return new Uint8Array(await crypto.subtle.digest("SHA-256", material));
}

async function encode(payload: Record<string, unknown>, maxAge = MAX_AGE) {
  return new EncryptJWT(payload)
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .setIssuedAt()
    .setExpirationTime(`${maxAge}s`)
    .encrypt(await encryptionKey());
}

export async function readSession() {
  const value = (await cookies()).get(COOKIE)?.value;
  if (!value) return null;
  try {
    const { payload } = await jwtDecrypt(value, await encryptionKey());
    return payload as unknown as Session;
  } catch {
    return null;
  }
}

export async function writeSession(session: Session) {
  (await cookies()).set(COOKIE, await encode(session as unknown as Record<string, unknown>), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  });
}

export async function clearSession() {
  (await cookies()).set(COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  });
}

export function validCsrf(session: Session, supplied: string | null) {
  return Boolean(supplied && supplied.length > 20 && supplied === session.csrf);
}
