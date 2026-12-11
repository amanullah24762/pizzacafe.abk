import { NextResponse } from "next/server";
import { quickCheckEnv } from "@/lib/env";
import { getProfile } from "@/lib/quickcheck";
import { readSession } from "@/lib/session";

function findImage(value: unknown, key = "", depth = 0, requireImageKey = true): string | null {
  if (depth > 5 || value === null || value === undefined) return null;
  if (typeof value === "string" && value.trim()) {
    const text = value.trim();
    const imageKey = /photo|photograph|image|avatar|picture|profilepic|photopath|imagepath|picturepath|filepath/i.test(key);
    const imageValue = /^data:image\//i.test(text) || /^https?:\/\//i.test(text) || /\.(?:png|jpe?g|webp|gif)(?:\?.*)?$/i.test(text) || /^[a-z0-9+/=\s]{200,}$/i.test(text);
    if ((!requireImageKey || imageKey) && (imageKey || imageValue)) return text;
  }
  if (Array.isArray(value)) {
    for (const item of value) { const found = findImage(item, key, depth + 1, requireImageKey); if (found) return found; }
  } else if (typeof value === "object") {
    for (const [nestedKey, item] of Object.entries(value as Record<string, unknown>)) {
      const found = findImage(item, nestedKey, depth + 1, requireImageKey); if (found) return found;
    }
  }
  return null;
}

function findPreferredImageUrl(value: unknown, depth = 0): string | null {
  if (depth > 5 || value === null || value === undefined) return null;
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findPreferredImageUrl(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (typeof value !== "object") return null;
  const entries = Object.entries(value as Record<string, unknown>);
  for (const [key, item] of entries) {
    if (!/(?:profile|employee|photo|avatar|picture)?imageurl|photo_url|avatar_url|picture_url/i.test(key)) continue;
    if (typeof item === "string" && (/^https?:\/\//i.test(item.trim()) || /^data:image\//i.test(item.trim()))) return item.trim();
  }
  for (const [, item] of entries) {
    const found = findPreferredImageUrl(item, depth + 1);
    if (found) return found;
  }
  return null;
}

export async function GET() {
  const session = await readSession();
  if (!session) return new NextResponse(null, { status: 401 });
  try {
    const profile = await getProfile(session.token);
    // Prefer the complete image URL over filename/path metadata that often
    // appears earlier in QuickCheck's EmployeeImages array.
    const image = findPreferredImageUrl(profile) ?? findImage(profile) ?? findImage(profile, "", 0, false);
    if (!image) return new NextResponse(null, { status: 404 });
    const cleanImage = image.trim().replace(/^['"]|['"]$/g, "");
    const embedded = cleanImage.match(/^data:(image\/(?:png|jpe?g|webp|gif));base64,([\s\S]+)$/i);
    if (embedded) return new NextResponse(Uint8Array.from(atob(embedded[2].replace(/\s/g, "")), (character) => character.charCodeAt(0)), { headers: { "Content-Type": embedded[1].toLowerCase(), "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
    const compactBase64 = cleanImage.replace(/\s/g, "");
    if (/^[a-z0-9+/=]{200,}$/i.test(compactBase64)) return new NextResponse(Uint8Array.from(atob(compactBase64), (character) => character.charCodeAt(0)), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
    const environment = quickCheckEnv();
    const base = new URL(environment.QUICKCHECK_BASE_URL);
    const normalizedImage = cleanImage.replace(/\\/g, "/").replace(/^~\//, "/");
    const candidateUrl = new URL(normalizedImage, `${base.origin}/`);
    if (candidateUrl.hostname !== base.hostname || candidateUrl.port !== base.port) return new NextResponse(null, { status: 400 });
    const imageUrl = new URL(`${candidateUrl.pathname}${candidateUrl.search}`, `${base.origin}/`);
    const response = await fetch(imageUrl, { headers: { token: session.token, Authorization: `Bearer ${session.token}`, Accept: "image/*", "User-Agent": "QuickCheck-Attendance-Portal/1.0" }, cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(15_000) });
    let contentType = response.headers.get("content-type")?.split(";")[0]?.toLowerCase() ?? "";
    if (!/^image\/(?:png|jpe?g|webp|gif)$/.test(contentType)) {
      const extension = imageUrl.pathname.match(/\.(png|jpe?g|webp|gif)$/i)?.[1]?.toLowerCase();
      contentType = extension ? `image/${extension === "jpg" ? "jpeg" : extension}` : "";
    }
    if (!response.ok) return new NextResponse(null, { status: 404 });
    const body = await response.arrayBuffer();
    if (!contentType) {
      const bytes = new Uint8Array(body.slice(0, 12));
      if (bytes[0] === 0xff && bytes[1] === 0xd8) contentType = "image/jpeg";
      else if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) contentType = "image/png";
      else if (String.fromCharCode(...bytes.slice(0, 4)) === "GIF8") contentType = "image/gif";
      else if (String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") contentType = "image/webp";
    }
    if (!contentType) return new NextResponse(null, { status: 404 });
    return new NextResponse(body, { headers: { "Content-Type": contentType, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
