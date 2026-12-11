import { Redis } from "@upstash/redis";

const redis = Redis.fromEnv();
const DEFAULT_LATE_TIME = "09:10";

function key(email: string) {
  return `attendance-settings:${email.trim().toLowerCase()}`;
}

export async function readLateTime(email: string) {
  const value = await redis.get<string>(key(email));
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value ?? "") ? value as string : DEFAULT_LATE_TIME;
}

export async function saveLateTime(email: string, lateTime: string) {
  await redis.set(key(email), lateTime);
}

export { DEFAULT_LATE_TIME };
