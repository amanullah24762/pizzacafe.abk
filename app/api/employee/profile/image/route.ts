import { NextResponse } from "next/server";
import { quickCheckEnv } from "@/lib/env";
import { getProfile } from "@/lib/quickcheck";
import { readSession } from "@/lib/session";

function findImage(value: unknown, key = "", depth = 0): string | null {
  if (depth > 5 || value === null || value === undefined) return null;
    if (typeof value === "string" && /photo|image|avatar|picture|profilepic|photopath|imagepath/i.test(key) && value.trim()) return value.trim();
  if (Array.isArray(value)) {
    for (const item of value) { const found = findImage(item, key, depth + 1); if (found) return found; }
  } else if (typeof value === "object") {
    for (const [nestedKey, item] of Object.entries(value as Record<string, unknown>)) {
      const found = findImage(item, nestedKey, depth + 1); if (found) return found;
    }
  }
  return null;
}

export async function GET() {
  const session = await readSession();
  if (!session) return new NextResponse(null, { status: 401 });
  try {
    const profile = await getProfile(session.token);
    const image = findImage(profile);
    if (!image) return new NextResponse(null, { status: 404 });
    const embedded = image.match(/^data:(image\/(?:png|jpe?g|webp|gif));base64,(.+)$/i);
    if (embedded) return new NextResponse(Uint8Array.from(atob(embedded[2]), (character) => character.charCodeAt(0)), { headers: { "Content-Type": embedded[1].toLowerCase(), "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
    if (/^[a-z0-9+/=]{200,}$/i.test(image)) return new NextResponse(Uint8Array.from(atob(image), (character) => character.charCodeAt(0)), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
    const environment = quickCheckEnv();
    const base = new URL(environment.QUICKCHECK_BASE_URL);
    const normalizedImage = image.trim().replace(/^~\//, "/");
    const candidateUrl = new URL(normalizedImage, `${base.origin}/`);
    if (candidateUrl.origin !== base.origin) return new NextResponse(null, { status: 400 });
    const imageUrl = new URL(`${candidateUrl.pathname}${candidateUrl.search}`, `${base.origin}/`);
    const response = await fetch(imageUrl, { headers: { token: session.token, Accept: "image/*", "User-Agent": "QuickCheck-Attendance-Portal/1.0" }, cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(15_000) });
    let contentType = response.headers.get("content-type")?.split(";")[0]?.toLowerCase() ?? "";
    if (!/^image\/(?:png|jpe?g|webp|gif)$/.test(contentType)) {
      const extension = imageUrl.pathname.match(/\.(png|jpe?g|webp|gif)$/i)?.[1]?.toLowerCase();
      contentType = extension ? `image/${extension === "jpg" ? "jpeg" : extension}` : "";
    }
    if (!response.ok || !contentType) return new NextResponse(null, { status: 404 });
    return new NextResponse(await response.arrayBuffer(), { headers: { "Content-Type": contentType, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
