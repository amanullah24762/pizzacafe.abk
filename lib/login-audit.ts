export type LoginAuditEntry = { email: string; name: string | null; employeeId: string | null; loggedInAt: string };
const globalAudit = globalThis as typeof globalThis & { quickCheckLoginAudit?: LoginAuditEntry[] };
const entries = globalAudit.quickCheckLoginAudit ?? [];
globalAudit.quickCheckLoginAudit = entries;

export function recordLogin(entry: LoginAuditEntry) {
  entries.push(entry);
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  while (entries.length && new Date(entries[0].loggedInAt).getTime() < cutoff) entries.shift();
  if (entries.length > 500) entries.splice(0, entries.length - 500);
}

function pakistanDate(value: string | Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
}

export function todaysLoginAudit() {
  const today = pakistanDate(new Date());
  return entries.filter((entry) => pakistanDate(entry.loggedInAt) === today).slice().reverse();
}

