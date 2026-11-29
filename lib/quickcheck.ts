import { z } from "zod";
import { decodeJwt } from "jose";
import { quickCheckEnv } from "@/lib/env";

const statusSchema = z.object({ code: z.coerce.number(), message: z.string() });
const loginSchema = z.object({ status: statusSchema, result: z.array(z.object({ token: z.string().optional(), isAuthenticated: z.union([z.boolean(), z.string(), z.number()]).optional() }).passthrough()) });
const attendanceSchema = z.object({ status: statusSchema, result: z.array(z.unknown()).default([]) });

async function post(path: string, body: unknown, token?: string) {
  let response: Response;
  try {
    const environment = quickCheckEnv();
    response = await fetch(`${environment.QUICKCHECK_BASE_URL.replace(/\/$/, "")}${path}`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "User-Agent": "QuickCheck-Attendance-Portal/1.0",
      ...(token ? { token } : {}),
    },
    body: JSON.stringify(body),
    cache: "no-store",
    redirect: "follow",
    signal: AbortSignal.timeout(15000),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") throw new Error("QuickCheck connection timed out from the application server.");
    throw new Error("Unable to contact QuickCheck from the application server. Check the production QUICKCHECK_BASE_URL and upstream firewall access.");
  }
  const responseText = await response.text();
  let data: unknown = null;
  try {
    data = responseText ? JSON.parse(responseText) : null;
  } catch {
    data = null;
  }
  return { response, data, contentType: response.headers.get("content-type")?.split(";")[0]?.toLowerCase() ?? "" };
}

export async function login(email: string, password: string) {
  const { response, data, contentType } = await post("/api/Employee/Login", { email, password });
  const parsed = loginSchema.safeParse(data);
  if (!parsed.success) {
    if (response.status === 401 && contentType === "text/html") {
      throw new Error("The configured QuickCheck host returned an HTML access-denied page instead of the login API. Use an API base URL accessible to this app, or enable the host's required server-to-server access.");
    }
    if (!response.ok) {
      const body = data && typeof data === "object" ? data as Record<string, unknown> : {};
      const message = [body.message, body.Message, body.error, body.title].find((value): value is string => typeof value === "string" && Boolean(value.trim()));
      throw new Error(message || `QuickCheck login was unauthorized or rejected (HTTP ${response.status}). Check the employee credentials and API access.`);
    }
    throw new Error("QuickCheck returned an unexpected login response.");
  }
  const auth = parsed.data.result[0];
  const authenticated = auth?.isAuthenticated === true || auth?.isAuthenticated === 1 || auth?.isAuthenticated === "1" || auth?.isAuthenticated === "true";
  if (!response.ok || parsed.data.status.code !== 0 || !authenticated || !auth?.token) throw new Error(parsed.data.status.message || "Invalid email or password.");
  return auth.token;
}

export async function getProfile(token: string) {
  const { response, data } = await post("/api/Employee/getProfile", {}, token);
  const parsed = attendanceSchema.safeParse(data);
  if (!response.ok || !parsed.success || parsed.data.status.code !== 0) {
    throw new Error(parsed.success ? parsed.data.status.message || "Unable to load employee profile." : "QuickCheck returned an unexpected profile response.");
  }
  const first = parsed.data.result[0];
  if (first === null || typeof first !== "object" || Array.isArray(first)) return undefined;
  const record = first as Record<string, unknown>;
  const nested = Object.entries(record).find(([key, value]) =>
    /employee.*profile|profile.*detail|employee.*detail|profile|employee/i.test(key)
      && value !== null && typeof value === "object" && !Array.isArray(value),
  );
  return nested ? { ...record, ...(nested[1] as Record<string, unknown>) } : record;
}

export async function getPayrollPeriods(token: string) {
  const { response, data } = await post("/api/PayrollSalary/getEmployeePayrollPeriods", {}, token);
  const parsed = attendanceSchema.safeParse(data);
  if (!response.ok || !parsed.success || parsed.data.status.code !== 0) {
    throw new Error(parsed.success ? parsed.data.status.message || "Unable to load payroll periods." : "QuickCheck returned an unexpected payroll-period response.");
  }
  const isRecord = (item: unknown): item is Record<string, unknown> => item !== null && typeof item === "object" && !Array.isArray(item);
  const direct = parsed.data.result.filter(isRecord);
  const findPeriods = (value: unknown, depth = 0): Record<string, unknown>[] | null => {
    if (depth > 5) return null;
    if (Array.isArray(value)) {
      const objects = value.filter(isRecord);
      const looksLikePeriods = objects.length > 0 && objects.some((item) =>
        Object.keys(item).some((key) => /period|payroll.?month|salary.?month|from.?date|start.?date/i.test(key)),
      );
      if (looksLikePeriods) return objects;
      for (const item of value) {
        const nested = findPeriods(item, depth + 1);
        if (nested) return nested;
      }
      return null;
    }
    if (isRecord(value)) {
      const preferred = Object.entries(value).filter(([key]) => /period|payroll|salary|record|row|data|result/i.test(key));
      for (const [, item] of preferred) {
        const nested = findPeriods(item, depth + 1);
        if (nested) return nested;
      }
      for (const item of Object.values(value)) {
        const nested = findPeriods(item, depth + 1);
        if (nested) return nested;
      }
    }
    return null;
  };
  return findPeriods(parsed.data.result) ?? direct;
}

export async function getAttendanceRange(token: string, fromDate: string, toDate: string) {
  const { response, data } = await post("/api/EmployeeAttendance/getMyDailyAttendance", { fromDate, toDate }, token);
  const parsed = attendanceSchema.safeParse(data);
  if (!response.ok || !parsed.success || parsed.data.status.code !== 0) {
    throw new Error(parsed.success ? parsed.data.status.message || "Unable to load attendance history." : "QuickCheck returned an unexpected attendance-history response.");
  }
  const records = parsed.data.result.filter((item): item is Record<string, unknown> => item !== null && typeof item === "object" && !Array.isArray(item));
  if (records.length === 1) {
    const wrapper = records[0];
    const nested = Object.entries(wrapper).find(([key, value]) => /attendance|record|detail|daily|rows/i.test(key) && Array.isArray(value));
    if (nested) return (nested[1] as unknown[]).filter((item): item is Record<string, unknown> => item !== null && typeof item === "object" && !Array.isArray(item));
  }
  return records;
}

export type AttendanceLocation = {
  id: string;
  name: string;
  latitude: string;
  longitude: string;
  radiusMeters: number | null;
};

export type ScannedAttendanceLocation = AttendanceLocation & {
  mobileAttendanceAllowed: boolean | null;
};

export async function scanAttendanceLocations(token: string) {
  const { response, data } = await post("/api/Employee/getAttendanceLocations", {}, token);
  const parsed = attendanceSchema.safeParse(data);
  if (!response.ok || !parsed.success || parsed.data.status.code !== 0) {
    throw new Error(parsed.success ? parsed.data.status.message || "Unable to scan attendance locations." : "QuickCheck returned an unexpected locations response.");
  }
  const enabled = (value: unknown) => value === true || value === 1 || value === "1" || String(value).toLowerCase() === "true";
  const configurations: Record<string, unknown>[] = [];
  const visit = (value: unknown, depth = 0) => {
    if (depth > 5 || !value || typeof value !== "object") return;
    if (Array.isArray(value)) { value.forEach((item) => visit(item, depth + 1)); return; }
    const record = value as Record<string, unknown>;
    if (Array.isArray(record.Locations) || Array.isArray(record.locations)) configurations.push(record);
    Object.values(record).forEach((item) => visit(item, depth + 1));
  };
  visit(parsed.data.result);
  const scanned = new Map<string, ScannedAttendanceLocation>();
  for (const configuration of configurations) {
    const configurationFlag = configuration.IsMobileAttendanceAllowed ?? configuration.isMobileAttendanceAllowed;
    const rawLocations = Array.isArray(configuration.Locations) ? configuration.Locations : Array.isArray(configuration.locations) ? configuration.locations : [];
    for (const raw of rawLocations) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
      const location = raw as Record<string, unknown>;
      const id = location.LocationId ?? location.locationId ?? location.Id ?? location.id;
      const latitude = location.LocationLatitude ?? location.latitude;
      const longitude = location.LocationLongitude ?? location.longitude;
      if (id === undefined || latitude === undefined || longitude === undefined) continue;
      const locationFlag = location.IsMobileAttendanceAllowed ?? location.isMobileAttendanceAllowed;
      const permissionValue = locationFlag ?? configurationFlag;
      const item: ScannedAttendanceLocation = {
        id: String(id),
        name: String(location.LocationName ?? location.locationName ?? location.Name ?? location.name ?? `Location ${id}`),
        latitude: String(latitude),
        longitude: String(longitude),
        radiusMeters: Number.isFinite(Number(location.LocationAttendanceRadius ?? location.radiusMeters)) ? Number(location.LocationAttendanceRadius ?? location.radiusMeters) : null,
        mobileAttendanceAllowed: permissionValue === undefined || permissionValue === null ? null : enabled(permissionValue),
      };
      const existing = scanned.get(item.id);
      if (!existing || existing.mobileAttendanceAllowed === null || item.mobileAttendanceAllowed === true) scanned.set(item.id, item);
    }
  }
  return [...scanned.values()];
}

export async function getAttendanceLocations(token: string) {
  const { response, data } = await post("/api/Employee/getAttendanceLocations", {}, token);
  const parsed = attendanceSchema.safeParse(data);
  if (!response.ok || !parsed.success || parsed.data.status.code !== 0) {
    throw new Error(parsed.success ? parsed.data.status.message || "Unable to load attendance locations." : "QuickCheck returned an unexpected locations response.");
  }
  const result = parsed.data.result[0];
  const configuration = result && typeof result === "object" && !Array.isArray(result) ? result as Record<string, unknown> : {};
  const rawLocations = Array.isArray(configuration.Locations) ? configuration.Locations : [];
  const locations: AttendanceLocation[] = rawLocations.flatMap((raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
    const location = raw as Record<string, unknown>;
    const id = location.LocationId ?? location.locationId ?? location.Id ?? location.id;
    const latitude = location.LocationLatitude ?? location.latitude;
    const longitude = location.LocationLongitude ?? location.longitude;
    if (id === undefined || latitude === undefined || longitude === undefined) return [];
    return [{
      id: String(id),
      name: String(location.LocationName ?? location.locationName ?? location.Name ?? `Location ${id}`),
      latitude: String(latitude),
      longitude: String(longitude),
      radiusMeters: Number.isFinite(Number(location.LocationAttendanceRadius)) ? Number(location.LocationAttendanceRadius) : null,
    }];
  });
  const enabled = (value: unknown) => value === true || value === 1 || value === "1" || value === "true";
  return {
    locations,
    restrictionEnabled: enabled(configuration.IsRestrictionEnabled),
    mobileAttendanceAllowed: enabled(configuration.IsMobileAttendanceAllowed),
  };
}

export async function getPayslip(token: string, periodId: string, employeeId: string) {
  const environment = quickCheckEnv();
  const baseUrl = environment.QUICKCHECK_BASE_URL.replace(/\/$/, "");
  const query = new URLSearchParams({ PeriodId: periodId, EmployeeIds: employeeId });
  const response = await fetch(`${baseUrl}/api/PayrollSalary/getPayslipJS?${query}`, {
    headers: { Accept: "text/html", token, "User-Agent": "QuickCheck-Attendance-Portal/1.0" },
    cache: "no-store", signal: AbortSignal.timeout(15_000),
  });
  const html = await response.text();
  if (!response.ok) throw new Error(`QuickCheck payslip request failed (HTTP ${response.status}).`);
  return html;
}

export function nameFromToken(token: string): string | null {
  try {
    const claims = decodeJwt(token);
    const preferred = ["EmployeeName", "EmployeeFullName", "FullName", "display_name", "name", "Name"];
    for (const key of preferred) {
      const value = claims[key];
      if (typeof value === "string" && value.trim()) return value.trim();
    }
    const firstName = claims.firstName ?? claims.FirstName ?? claims.given_name;
    const lastName = claims.lastName ?? claims.LastName ?? claims.family_name;
    const combined = [firstName, lastName].filter((part): part is string => typeof part === "string" && Boolean(part.trim())).join(" ").trim();
    return combined || null;
  } catch { return null; }
}

export function employeeIdFromToken(token: string): string | null {
  try {
    const value = decodeJwt(token).EmployeeId;
    return typeof value === "string" || typeof value === "number" ? String(value) : null;
  } catch {
    return null;
  }
}

export async function checkIn(token: string, latitude: string, longitude: string, checkType: "0" | "1") {
  const { response, data } = await post("/api/AttendanceData/insertCheckInOutMobile", { checkType, latitude, longitude, CustomerDeviceType: "MOBILE" }, token);
  const parsed = attendanceSchema.safeParse(data);
  if (!parsed.success) return { ok: false, message: response.ok ? "QuickCheck returned an unexpected response." : "QuickCheck is unavailable." };
  return { ok: response.ok && parsed.data.status.code === 0, message: parsed.data.status.message };
}
