import { getSessionCookie } from "better-auth/cookies";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

export function proxy(request: NextRequest) {
  if (getSessionCookie(request)) {
    return NextResponse.next();
  }
  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  }
  const next = new URLSearchParams({ next: `${pathname}${search}` });
  return new NextResponse(null, { status: 307, headers: { location: `/signin?${next}` } });
}

export const config = {
  matcher: [
    "/create/:path*",
    "/edit/:path*",
    "/library/:path*",
    "/shot-fixture/:path*",
    "/settings/:path*",
    "/projects/:path*",
    "/api/projects/:path*",
    "/consent/:path*",
    "/api/account/:path*",
    "/api/llm/:path*",
    "/api/fal/:path*",
    "/api/hooks/:path*",
  ],
};
