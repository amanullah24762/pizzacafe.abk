import { z } from "zod";

const baseUrlSchema = z
  .string()
  .url("QUICKCHECK_BASE_URL must be a valid URL.");
export function quickCheckEnv() {
  return {
    QUICKCHECK_BASE_URL: baseUrlSchema.parse(process.env.QUICKCHECK_BASE_URL),
    QUICKCHECK_PROTECTION_BYPASS: process.env.QUICKCHECK_PROTECTION_BYPASS?.trim() || process.env.VERCEL_PROTECTION_BYPASS?.trim() || undefined,
  };
}

export function sessionEnv() {
  return {
    SESSION_SECRET: z
      .string()
      .min(32, "SESSION_SECRET must contain at least 32 characters.")
      .parse(process.env.SESSION_SECRET),
  };
}
