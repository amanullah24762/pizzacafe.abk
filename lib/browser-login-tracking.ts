"use client";

export type TrackedEmployee = { email: string; enabled: boolean };
export type BrowserLoginRecord = { email: string; loggedInAt: string };

const EMPLOYEE_KEY = "quickcheck:tracking:employees:v1";
const LOGIN_KEY = "quickcheck:tracking:logins:v1";
const RETENTION_MS = 24 * 60 * 60 * 1000;

function normalizeEmail(email: string) { return email.trim().toLowerCase(); }

function readArray<T>(key: string): T[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(value) ? value as T[] : [];
  } catch {
    return [];
  }
}

export function readTrackedEmployees(): TrackedEmployee[] {
  return readArray<TrackedEmployee>(EMPLOYEE_KEY)
    .filter((item) => item && typeof item.email === "string" && typeof item.enabled === "boolean")
    .map((item) => ({ email: normalizeEmail(item.email), enabled: item.enabled }));
}

export function writeTrackedEmployees(employees: TrackedEmployee[]) {
  window.localStorage.setItem(EMPLOYEE_KEY, JSON.stringify(employees));
}

export function readRecentLoginRecords(now = Date.now()): BrowserLoginRecord[] {
  const records = readArray<BrowserLoginRecord>(LOGIN_KEY).filter((item) => {
    if (!item || typeof item.email !== "string" || typeof item.loggedInAt !== "string") return false;
    const timestamp = new Date(item.loggedInAt).getTime();
    return Number.isFinite(timestamp) && timestamp <= now && now - timestamp < RETENTION_MS;
  });
  try { window.localStorage.setItem(LOGIN_KEY, JSON.stringify(records)); } catch { /* Storage may be unavailable. */ }
  return records.map((item) => ({ ...item, email: normalizeEmail(item.email) }));
}

export function recordAuthorizedBrowserLogin(email: string, now = new Date()) {
  const normalizedEmail = normalizeEmail(email);
  if (!readTrackedEmployees().some((employee) => employee.email === normalizedEmail && employee.enabled)) return false;
  const records = readRecentLoginRecords(now.getTime());
  records.push({ email: normalizedEmail, loggedInAt: now.toISOString() });
  try {
    window.localStorage.setItem(LOGIN_KEY, JSON.stringify(records));
    return true;
  } catch {
    return false;
  }
}

export function pakistanDate(value: string | Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
}

export function pakistanDateTime(value: string | Date) {
  return new Intl.DateTimeFormat("en-PK", { timeZone: "Asia/Karachi", dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

