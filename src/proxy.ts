import { NextResponse } from "next/server";

/**
 * Next.js 16 Proxy (formerly middleware): passes requests through.
 * Session cookies (`rw_session` / `rw_mock_session`) are HTTP-only HMAC tokens
 * verified on the server in `getAuthUser`.
 */
export async function proxy() {
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
