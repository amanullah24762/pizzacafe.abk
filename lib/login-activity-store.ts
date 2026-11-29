import { Redis } from "@upstash/redis";
import type { LoginDeviceMetadata } from "@/lib/login-device";

const redis = Redis.fromEnv();
const INDEX_KEY = "quickcheck:login-activity:index:v1";
const EVENT_KEY_PREFIX = "quickcheck:login-activity:event:v1:";
const RETENTION_SECONDS = 24 * 60 * 60;
const AUTHORIZED_VIEWER = "asifaman0939@gmail.com";

export type LoginActivityRecord = { email: string; loggedInAt: string } & Partial<LoginDeviceMetadata>;

export async function recordSuccessfulLogin(email: string, device: LoginDeviceMetadata, now = new Date()) {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) throw new Error("Cannot record login without an employee email.");
  const record: LoginActivityRecord = { email: normalizedEmail, loggedInAt: now.toISOString(), ...device };
  const id = crypto.randomUUID();
  const pipeline = redis.pipeline();
  pipeline.set(`${EVENT_KEY_PREFIX}${id}`, JSON.stringify(record), { ex: RETENTION_SECONDS });
  pipeline.zremrangebyscore(INDEX_KEY, 0, now.getTime() - RETENTION_SECONDS * 1000);
  pipeline.zadd(INDEX_KEY, { score: now.getTime(), member: id });
  pipeline.expire(INDEX_KEY, RETENTION_SECONDS);
  await pipeline.exec();
}

export async function getRecentLoginActivity(now = Date.now()): Promise<LoginActivityRecord[]> {
  const cutoff = now - RETENTION_SECONDS * 1000;
  await redis.zremrangebyscore(INDEX_KEY, 0, cutoff);
  const ids = await redis.zrange<string[]>(INDEX_KEY, 0, -1);
  const values = await Promise.all(ids.map((id) => redis.get<string>(`${EVENT_KEY_PREFIX}${id}`)));
  const records = values.flatMap((value) => {
    let parsed: unknown = value;
    if (typeof value === "string") {
      try {
        parsed = JSON.parse(value);
      } catch {
        return [];
      }
    }
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return [];
    try {
      const record = parsed as Partial<LoginActivityRecord>;
      const email = typeof record.email === "string" ? record.email.trim().toLowerCase() : "";
      const loggedInAt = typeof record.loggedInAt === "string" ? record.loggedInAt : "";
      const timestamp = loggedInAt ? new Date(loggedInAt).getTime() : NaN;
      if (!email.includes("@") || !Number.isFinite(timestamp) || timestamp <= cutoff || timestamp > now) return [];
      const deviceType = record.deviceType === "Desktop" || record.deviceType === "Mobile" || record.deviceType === "Tablet" ? record.deviceType : undefined;
      const deviceBrand = typeof record.deviceBrand === "string" ? record.deviceBrand.slice(0, 40) : undefined;
      const deviceModel = typeof record.deviceModel === "string" ? record.deviceModel.slice(0, 80) : undefined;
      const deviceDescription = typeof record.deviceDescription === "string" ? record.deviceDescription.slice(0, 100) : undefined;
      const operatingSystem = typeof record.operatingSystem === "string" ? record.operatingSystem.slice(0, 80) : undefined;
      const browser = typeof record.browser === "string" ? record.browser.slice(0, 50) : undefined;
      const browserVersion = typeof record.browserVersion === "string" ? record.browserVersion.slice(0, 30) : undefined;
      const ipAddress = typeof record.ipAddress === "string" ? record.ipAddress.slice(0, 64) : undefined;
      return [{ email, loggedInAt, ...(deviceType ? { deviceType } : {}), ...(deviceBrand ? { deviceBrand } : {}), ...(deviceModel ? { deviceModel } : {}), ...(deviceDescription ? { deviceDescription } : {}), ...(operatingSystem ? { operatingSystem } : {}), ...(browser ? { browser } : {}), ...(browserVersion ? { browserVersion } : {}), ...(ipAddress ? { ipAddress } : {}) }];
    } catch {
      return [];
    }
  });
  return records.sort((left, right) => right.loggedInAt.localeCompare(left.loggedInAt));
}

export async function getLatestLoginActivityForEmployee(email: string): Promise<LoginActivityRecord | null> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) return null;
  const records = await getRecentLoginActivity();
  return records.find((record) => record.email === normalizedEmail) ?? null;
}

export function isAuthorizedLoginActivityViewer(email: string) {
  return email.trim().toLowerCase() === AUTHORIZED_VIEWER;
}
