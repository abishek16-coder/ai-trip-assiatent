import { NextRequest, NextResponse } from "next/server";

const cache = new Map<string, string>();

export async function GET(req: NextRequest) {
  const query = req.nextUrl.searchParams.get("query");
  if (!query) {
    return NextResponse.json({ error: "Missing query" }, { status: 400 });
  }

  const cached = cache.get(query);
  if (cached) {
    return NextResponse.json({ url: cached });
  }

  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ url: getFallback(query) });
  }

  try {
    const searchRes = await fetch(
      "https://places.googleapis.com/v1/places:searchText",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask": "places.photos",
        },
        body: JSON.stringify({
          textQuery: query,
          maxResultCount: 1,
        }),
      }
    );

    if (!searchRes.ok) {
      return NextResponse.json({ url: getFallback(query) });
    }

    const searchData = await searchRes.json();
    const photo = searchData?.places?.[0]?.photos?.[0];

    if (!photo?.name) {
      return NextResponse.json({ url: getFallback(query) });
    }

    const photoUrl = `https://places.googleapis.com/v1/${photo.name}/media?maxWidthPx=800&key=${apiKey}`;

    cache.set(query, photoUrl);

    return NextResponse.json({ url: photoUrl });
  } catch {
    return NextResponse.json({ url: getFallback(query) });
  }
}

function getFallback(query: string): string {
  const encoded = encodeURIComponent(query);
  return `https://source.unsplash.com/featured/800x600/?${encoded},travel`;
}
