import { NextRequest, NextResponse } from "next/server";

export function middleware(request: NextRequest) {
  const hasSession = request.cookies.has("qc_session");
  if (request.nextUrl.pathname.startsWith("/dashboard") && !hasSession) return NextResponse.redirect(new URL("/login", request.url));
  if (request.nextUrl.pathname === "/login" && hasSession) return NextResponse.redirect(new URL("/dashboard", request.url));
  return NextResponse.next();
}
export const config = { matcher: ["/login", "/dashboard/:path*"] };
