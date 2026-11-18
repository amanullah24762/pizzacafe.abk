export const ACCESS_COOKIE = "qc_portal_access";
export const ACCESS_SECONDS = 60 * 60;

function bytes(value: string) { return new TextEncoder().encode(value); }
function base64Url(buffer: ArrayBuffer) {
  return btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function signingKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET must contain at least 32 characters.");
  return crypto.subtle.importKey("raw", bytes(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}
async function signature(expires: string) {
  return base64Url(await crypto.subtle.sign("HMAC", await signingKey(), bytes(`portal-access:${expires}`)));
}
export async function createAccessToken() {
  const expires = String(Math.floor(Date.now() / 1000) + ACCESS_SECONDS);
  return `${expires}.${await signature(expires)}`;
}
export async function validAccessToken(token: string | undefined) {
  if (!token) return false;
  const [expires, supplied, extra] = token.split(".");
  if (!expires || !supplied || extra || !/^\d+$/.test(expires) || Number(expires) <= Math.floor(Date.now() / 1000)) return false;
  const expected = await signature(expires);
  if (expected.length !== supplied.length) return false;
  let difference = 0;
  for (let index = 0; index < expected.length; index += 1) difference |= expected.charCodeAt(index) ^ supplied.charCodeAt(index);
  return difference === 0;
}
