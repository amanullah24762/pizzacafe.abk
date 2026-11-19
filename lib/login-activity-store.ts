import { Redis } from "@upstash/redis";

const redis = Redis.fromEnv();
const INDEX_KEY = "quickcheck:login-activity:index:v1";
const EVENT_KEY_PREFIX = "quickcheck:login-activity:event:v1:";
const RETENTION_SECONDS = 24 * 60 * 60;
const AUTHORIZED_VIEWER = "asifaman0939@gmail.com";

export type LoginActivityRecord = { email: string; loggedInAt: string };

export async function recordSuccessfulLogin(email: string, now = new Date()) {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) throw new Error("Cannot record login without an employee email.");
  const record: LoginActivityRecord = { email: normalizedEmail, loggedInAt: now.toISOString() };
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
    if (typeof value !== "string") return [];
    try {
      const parsed = JSON.parse(value) as Partial<LoginActivityRecord>;
      const timestamp = typeof parsed.loggedInAt === "string" ? new Date(parsed.loggedInAt).getTime() : NaN;
      if (typeof parsed.email !== "string" || !Number.isFinite(timestamp) || timestamp <= cutoff || timestamp > now) return [];
      return [{ email: parsed.email, loggedInAt: parsed.loggedInAt as string }];
    } catch {
      return [];
    }
  });
  return records.sort((left, right) => right.loggedInAt.localeCompare(left.loggedInAt));
}

export function isAuthorizedLoginActivityViewer(email: string) {
  return email.trim().toLowerCase() === AUTHORIZED_VIEWER;
}
