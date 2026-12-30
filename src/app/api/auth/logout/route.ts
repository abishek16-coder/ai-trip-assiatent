import { NextResponse } from "next/server";
import { MOCK_SESSION_COOKIE, SESSION_COOKIE, mockCookieOptions } from "@/lib/session";

export async function POST() {
  const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(SESSION_COOKIE, "", { ...mockCookieOptions(0), maxAge: 0 });
  response.cookies.set(MOCK_SESSION_COOKIE, "", { ...mockCookieOptions(0), maxAge: 0 });
  return response;
}
