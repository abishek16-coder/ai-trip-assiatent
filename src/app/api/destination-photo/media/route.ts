import { NextResponse } from "next/server";
import { getRuntimeConfig } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const name = (searchParams.get("name") ?? "").trim();
  const config = getRuntimeConfig();

  if (!name || !name.startsWith("places/") || !config.googlePlacesApiKey) {
    return new NextResponse("Not found", { status: 404 });
  }

  const url = `https://places.googleapis.com/v1/${name}/media?maxWidthPx=1200&key=${encodeURIComponent(config.googlePlacesApiKey)}`;
  const upstream = await fetch(url, { signal: AbortSignal.timeout(8_000), cache: "no-store" });
  if (!upstream.ok || !upstream.body) {
    return new NextResponse("Unavailable", { status: 502 });
  }

  return new NextResponse(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": upstream.headers.get("content-type") ?? "image/jpeg",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
