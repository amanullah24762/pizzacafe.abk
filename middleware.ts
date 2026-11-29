import { NextRequest, NextResponse } from "next/server";
import { ACCESS_COOKIE, validAccessToken } from "@/lib/access-gate";

export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const accessRoute = path === "/access" || path === "/api/access/unlock";
  const hostname = request.nextUrl.hostname;
  const isLocalDevelopment = process.env.NODE_ENV !== "production"
    && (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1");
  const hasAccess = isLocalDevelopment
    || await validAccessToken(request.cookies.get(ACCESS_COOKIE)?.value).catch(() => false);
  if (path === "/") return NextResponse.redirect(new URL(isLocalDevelopment ? "/login" : "/access", request.url));
  if (!accessRoute && !hasAccess) {
    if (path.startsWith("/api/")) return NextResponse.json({ ok: false, message: "Portal access required." }, { status: 401 });
    return NextResponse.redirect(new URL("/access", request.url));
  }
  const hasSession = request.cookies.has("qc_session");
  if (path.startsWith("/dashboard") && !hasSession) return NextResponse.redirect(new URL("/login", request.url));
  const response = NextResponse.next();
  response.headers.set("Accept-CH", "Sec-CH-UA-Model, Sec-CH-UA-Platform-Version");
  return response;
}
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
