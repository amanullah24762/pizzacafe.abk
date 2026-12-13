import { Redis } from "@upstash/redis";

const redis = Redis.fromEnv();

function key(email: string, periodId: string) {
  return `payroll-settings:${encodeURIComponent(email.trim().toLowerCase())}:${encodeURIComponent(periodId)}`;
}

export async function readCustomGrossSalary(email: string, periodId: string) {
  const value = await redis.get<number | string>(key(email, periodId));
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}

export async function saveCustomGrossSalary(email: string, periodId: string, amount: number) {
  await redis.set(key(email, periodId), amount);
}

export async function deleteCustomGrossSalary(email: string, periodId: string) {
  await redis.del(key(email, periodId));
}
