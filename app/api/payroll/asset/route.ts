import { NextRequest, NextResponse } from "next/server";
import { quickCheckEnv } from "@/lib/env";
import { readSession } from "@/lib/session";
import { hasPrivateFeatureUnlock, isPrivateFeatureOwner } from "@/lib/private-feature-gate";

const allowedImageTypes = new Set(["image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml"]);

function resolveAssetUrl(source: string, base: URL) {
  const normalized = source.trim().replace(/^~\//, "/");
  const candidate = new URL(normalized, `${base.origin}/`);
  if (candidate.hostname !== base.hostname) throw new Error("Invalid payroll asset host.");
  return new URL(`${candidate.pathname}${candidate.search}`, `${base.origin}/`);
}

export async function GET(request: NextRequest) {
  const session = await readSession();
  if (!session) return new NextResponse(null, { status: 401 });
  if (isPrivateFeatureOwner(session.email) && !(await hasPrivateFeatureUnlock(session.csrf))) return NextResponse.json({ ok: false, message: "Private feature password required." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const source = request.nextUrl.searchParams.get("url");
  if (!source || source.length > 2048) return new NextResponse(null, { status: 400 });

  try {
    const base = new URL(quickCheckEnv().QUICKCHECK_BASE_URL);
    const assetUrl = resolveAssetUrl(source, base);
    const response = await fetch(assetUrl, {
      headers: { Accept: "image/*", token: session.token, "User-Agent": "QuickCheck-Attendance-Portal/1.0" },
      cache: "no-store",
      redirect: "follow",
      signal: AbortSignal.timeout(15_000),
    });
    let contentType = response.headers.get("content-type")?.split(";")[0]?.toLowerCase() ?? "";
    if (!allowedImageTypes.has(contentType)) {
      const extension = assetUrl.pathname.match(/\.(png|jpe?g|webp|gif|svg)$/i)?.[1]?.toLowerCase();
      if (extension) contentType = extension === "svg" ? "image/svg+xml" : `image/${extension === "jpg" ? "jpeg" : extension}`;
    }
    if (!response.ok || !allowedImageTypes.has(contentType)) return new NextResponse(null, { status: 404 });
    return new NextResponse(await response.arrayBuffer(), {
      headers: { "Content-Type": contentType, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
    });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
