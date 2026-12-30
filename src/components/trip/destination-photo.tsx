"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { Compass, Shuffle } from "lucide-react";

type PhotoResult = {
  url: string | null;
  source: "google" | "wikimedia" | "fallback";
  attribution?: string;
};

type LocalPhoto = { src: string; alt: string };

/**
 * Bundled, licence-checked destination photography. Used when the live photo
 * lookup is unavailable (mock mode, no Places key, offline or a rate limit) so
 * a known destination never falls back to a bare placeholder.
 */
const LOCAL_PHOTOS: { match: RegExp; photo: LocalPhoto }[] = [
  {
    match: /udaipur|pichola|city palace|rajasthan|jaipur|jodhpur|jaisalmer|pushkar|bundi/i,
    photo: { src: "/destinations/udaipur.jpg", alt: "City Palace and Lake Pichola in Udaipur" },
  },
  {
    match: /ladakh|leh|zanskar|nubra|spiti|himalaya|himachal|manali|dharamshala|sikkim|gangtok|darjeeling/i,
    photo: { src: "/destinations/ladakh.jpg", alt: "Mountain road through the Zanskar Range in Ladakh" },
  },
  {
    match: /kerala|alleppey|alappuzha|backwater|kumarakom|munnar|kochi|kochin|wayanad|varkala|kovalam/i,
    photo: { src: "/destinations/kerala.jpg", alt: "Traditional houseboat on the Kerala backwaters" },
  },
  {
    match: /\bgoa\b|palolem|panaji|panjim|calangute|anjuna|gokarna|konkan/i,
    photo: { src: "/destinations/goa.jpg", alt: "Palolem Beach coastline in South Goa" },
  },
];

function localPhotoFor(destination: string): LocalPhoto | null {
  for (const entry of LOCAL_PHOTOS) {
    if (entry.match.test(destination)) return entry.photo;
  }
  return null;
}

function stableInitialSeed(destination: string): number {
  let h = 0;
  for (let i = 0; i < destination.length; i++) {
    h = (h * 31 + destination.charCodeAt(i)) | 0;
  }
  return Math.abs(h) % 12;
}

export function DestinationPhoto({
  destination,
  variant = "banner",
  allowShuffle = true,
}: {
  destination: string;
  variant?: "banner" | "card";
  allowShuffle?: boolean;
}) {
  // Shuffle count is added to a destination-derived seed, so changing the
  // destination resets the lookup without an extra effect.
  const [shuffleCount, setShuffleCount] = useState(0);
  const seed = useMemo(() => stableInitialSeed(destination) + shuffleCount, [destination, shuffleCount]);
  const requestKey = `${destination}|${seed}`;

  // Results are tagged with the request they belong to, so a stale response
  // (or a previous destination) never renders under the new label.
  const [result, setResult] = useState<{ key: string; photo: PhotoResult } | null>(null);
  const [failed, setFailed] = useState<{ key: string; live: boolean; local: boolean } | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/destination-photo?q=${encodeURIComponent(destination)}&seed=${seed}`)
      .then(async (res) => (res.ok ? ((await res.json()) as PhotoResult) : null))
      .then((data) => {
        if (!cancelled) setResult({ key: requestKey, photo: data ?? { url: null, source: "fallback" } });
      })
      .catch(() => {
        if (!cancelled) setResult({ key: requestKey, photo: { url: null, source: "fallback" } });
      });
    return () => {
      cancelled = true;
    };
  }, [destination, seed, requestKey]);

  const local = useMemo(() => localPhotoFor(destination), [destination]);
  const photo = result && result.key === requestKey ? result.photo : null;
  const liveFailed = failed?.key === requestKey && failed.live;
  const localFailed = failed?.key === requestKey && failed.local;

  const liveSrc = photo?.url && !liveFailed ? photo.url : null;
  const localSrc = !liveSrc && local && !localFailed ? local.src : null;
  const src = liveSrc ?? localSrc;
  const alt = liveSrc ? `${destination} destination view` : (local?.alt ?? `${destination} destination view`);
  const isLoading = !src && !photo;
  const heightClass = variant === "card" ? "h-40 rounded-t-2xl" : "h-52 sm:h-64 rounded-2xl";

  return (
    <div
      className={`relative w-full overflow-hidden border border-border/80 bg-[#141416] ${heightClass}`}
      data-testid="destination-photo"
    >
      {src ? (
        <Image
          key={src}
          src={src}
          alt={alt}
          fill
          unoptimized
          loading={variant === "banner" ? "eager" : "lazy"}
          sizes={variant === "card" ? "(min-width: 768px) 50vw, 100vw" : "(min-width: 1280px) 1216px, 100vw"}
          onError={() =>
            setFailed({ key: requestKey, live: Boolean(liveSrc), local: !liveSrc })
          }
          className="object-cover"
        />
      ) : (
        <div
          className={`flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_28%_24%,rgba(245,158,11,0.22),transparent_58%)] ${
            isLoading ? "animate-pulse" : ""
          }`}
          aria-hidden="true"
        >
          <span className="flex size-12 items-center justify-center rounded-full border border-white/15 bg-white/5">
            <Compass className="size-6 text-accent" />
          </span>
        </div>
      )}

      <div
        className="pointer-events-none absolute inset-0 bg-linear-to-t from-black/75 via-black/10 to-transparent"
        aria-hidden="true"
      />

      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4">
        <div className="min-w-0">
          <p className="truncate font-heading text-lg font-semibold text-white drop-shadow-sm sm:text-xl">
            {destination}
          </p>
          {photo?.attribution && liveSrc ? (
            <p className="truncate text-[11px] text-white/75">Photo · {photo.attribution}</p>
          ) : null}
        </div>

        {allowShuffle ? (
          <button
            type="button"
            onClick={() => setShuffleCount((count) => count + 1 + Math.floor(Math.random() * 5))}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/25 bg-black/45 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm transition-colors hover:bg-black/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 print:hidden"
            title="Show another random photo for this destination"
          >
            <Shuffle className="size-3.5" aria-hidden="true" />
            Shuffle photo
          </button>
        ) : null}
      </div>
    </div>
  );
}
