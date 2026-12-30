import { NextResponse } from "next/server";
import { getRuntimeConfig } from "@/lib/env";

export const dynamic = "force-dynamic";

type PhotoPayload = {
  url: string | null;
  source: "google" | "wikimedia" | "fallback";
  attribution?: string;
};

async function tryGooglePlacePhoto(query: string, apiKey: string, seed: number): Promise<PhotoPayload | null> {
  try {
    const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": "places.photos",
      },
      body: JSON.stringify({ textQuery: query, maxResultCount: 1 }),
      signal: AbortSignal.timeout(5_000),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { places?: Array<{ photos?: Array<{ name?: string }> }> };
    const photos = data.places?.[0]?.photos?.filter((p) => typeof p.name === "string" && p.name.length > 0) ?? [];
    if (photos.length === 0) return null;
    const chosen = photos[Math.abs(seed) % photos.length]!;
    return {
      url: `/api/destination-photo/media?name=${encodeURIComponent(chosen.name!)}`,
      source: "google",
      attribution: "Google Places",
    };
  } catch {
    return null;
  }
}

async function tryWikimediaPhoto(query: string, seed: number): Promise<PhotoPayload | null> {
  try {
    const url = new URL("https://commons.wikimedia.org/w/api.php");
    url.searchParams.set("action", "query");
    url.searchParams.set("generator", "search");
    url.searchParams.set("gsrsearch", `${query} landmark OR landscape`);
    url.searchParams.set("gsrnamespace", "6");
    url.searchParams.set("gsrlimit", "12");
    url.searchParams.set("prop", "imageinfo");
    url.searchParams.set("iiprop", "url|mime");
    url.searchParams.set("iiurlwidth", "1200");
    url.searchParams.set("format", "json");

    const res = await fetch(url.toString(), {
      headers: { "User-Agent": "PayanamTripPlanner/1.0" },
      signal: AbortSignal.timeout(5_000),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            title?: string;
            imageinfo?: Array<{ thumburl?: string; url?: string; mime?: string }>;
          }
        >;
      };
    };
    const pages = Object.values(data.query?.pages ?? {});
    const candidates = pages
      .map((page) => {
        const info = page.imageinfo?.[0];
        const mime = info?.mime ?? "";
        const imgUrl = info?.thumburl ?? info?.url;
        if (!imgUrl || !/^image\/(jpeg|jpg|png|webp)$/i.test(mime)) return null;
        return imgUrl;
      })
      .filter((u): u is string => Boolean(u));

    if (candidates.length === 0) return null;
    const chosen = candidates[Math.abs(seed) % candidates.length]!;
    return {
      url: chosen,
      source: "wikimedia",
      attribution: "Wikimedia Commons",
    };
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = (searchParams.get("q") ?? "").trim();
  const seedRaw = Number(searchParams.get("seed") ?? "0");
  const seed = Number.isFinite(seedRaw) ? Math.floor(seedRaw) : Math.floor(Math.random() * 1000);

  if (!query) {
    return NextResponse.json({ url: null, source: "fallback" } satisfies PhotoPayload, {
      headers: { "Cache-Control": "no-store" },
    });
  }

  const config = getRuntimeConfig();
  if (config.forcedMock) {
    return NextResponse.json({ url: null, source: "fallback" } satisfies PhotoPayload, {
      headers: { "Cache-Control": "no-store" },
    });
  }

  if (config.googlePlacesApiKey) {
    const google = await tryGooglePlacePhoto(query, config.googlePlacesApiKey, seed);
    if (google) {
      return NextResponse.json(google, { headers: { "Cache-Control": "public, max-age=3600" } });
    }
  }

  const wiki = await tryWikimediaPhoto(query, seed);
  if (wiki) {
    return NextResponse.json(wiki, { headers: { "Cache-Control": "public, max-age=3600" } });
  }

  return NextResponse.json({ url: null, source: "fallback" } satisfies PhotoPayload, {
    headers: { "Cache-Control": "no-store" },
  });
}
