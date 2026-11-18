import { NextResponse } from "next/server";
import { quickCheckEnv } from "@/lib/env";
import { getProfile } from "@/lib/quickcheck";
import { readSession } from "@/lib/session";

function findImage(value: unknown, key = "", depth = 0): string | null {
  if (depth > 5 || value === null || value === undefined) return null;
  if (typeof value === "string" && /photo|image|avatar|picture|profilepic|photopath|imagepath/i.test(key)) return value.trim() || null;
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
    if (!image || image.startsWith("data:")) return new NextResponse(null, { status: 404 });
    const environment = quickCheckEnv();
    const base = new URL(environment.QUICKCHECK_BASE_URL);
    const imageUrl = new URL(image, base);
    if (imageUrl.origin !== base.origin) return new NextResponse(null, { status: 400 });
    const response = await fetch(imageUrl, { headers: { token: session.token, Accept: "image/*", ...(environment.QUICKCHECK_PROTECTION_BYPASS ? { "x-vercel-protection-bypass": environment.QUICKCHECK_PROTECTION_BYPASS } : {}) }, cache: "no-store", signal: AbortSignal.timeout(15_000) });
    const contentType = response.headers.get("content-type")?.split(";")[0]?.toLowerCase() ?? "";
    if (!response.ok || !/^image\/(?:png|jpe?g|webp|gif)$/.test(contentType)) return new NextResponse(null, { status: 404 });
    return new NextResponse(await response.arrayBuffer(), { headers: { "Content-Type": contentType, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
