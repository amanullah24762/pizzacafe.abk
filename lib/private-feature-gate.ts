import { cookies } from "next/headers";

export const PRIVATE_FEATURE_COOKIE = "qc_private_features";
export const PRIVATE_FEATURE_TTL_SECONDS = 15 * 60;
export const PRIVATE_FEATURE_OWNER = "asifaman0939@gmail.com";

function constantTimeEqual(left: string, right: string) {
  const length = Math.max(left.length, right.length);
  let difference = left.length ^ right.length;
  for (let index = 0; index < length; index += 1) difference |= (left.charCodeAt(index) || 0) ^ (right.charCodeAt(index) || 0);
  return difference === 0;
}

async function signingKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("Private feature signing is not configured.");
  return crypto.subtle.importKey("raw", new TextEncoder().encode(`private-feature-unlock:${secret}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}

function base64Url(buffer: ArrayBuffer) {
  return btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function signature(expires: string, sessionBinding: string) {
  return base64Url(await crypto.subtle.sign("HMAC", await signingKey(), new TextEncoder().encode(`private-features:${expires}:${sessionBinding}`)));
}

export function isPrivateFeatureOwner(email: string) {
  return email.trim().toLowerCase() === PRIVATE_FEATURE_OWNER;
}

export async function verifyPrivateFeaturesPassword(candidate: string) {
  const configured = process.env.PRIVATE_FEATURES_PASSWORD;
  if (!configured) throw new Error("Private feature password is not configured.");
  return constantTimeEqual(candidate, configured);
}

export async function createPrivateFeatureToken(sessionBinding: string) {
  const expires = String(Math.floor(Date.now() / 1000) + PRIVATE_FEATURE_TTL_SECONDS);
  return `${expires}.${await signature(expires, sessionBinding)}`;
}

export async function hasPrivateFeatureUnlock(sessionBinding: string) {
  const token = (await cookies()).get(PRIVATE_FEATURE_COOKIE)?.value;
  if (!token) return false;
  const [expires, supplied, extra] = token.split(".");
  if (!expires || !supplied || extra || !/^\d+$/.test(expires) || Number(expires) <= Math.floor(Date.now() / 1000)) return false;
  const expected = await signature(expires, sessionBinding);
  return constantTimeEqual(supplied, expected);
}
