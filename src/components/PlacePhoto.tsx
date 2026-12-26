"use client";

import { useEffect, useState } from "react";
import Image from "next/image";

interface PlacePhotoProps {
  query: string;
  alt: string;
  className?: string;
  fill?: boolean;
  width?: number;
  height?: number;
}

export function PlacePhoto({
  query,
  alt,
  className,
  fill,
  width = 400,
  height = 300,
}: PlacePhotoProps) {
  const [url, setUrl] = useState<string>("");

  useEffect(() => {
    fetch(`/api/place-photo?query=${encodeURIComponent(query)}`)
      .then((r) => r.json())
      .then((d) => setUrl(d.url ?? ""))
      .catch(() => setUrl(""));
  }, [query]);

  const fallback = `https://source.unsplash.com/featured/800x600/?${encodeURIComponent(query)},travel`;
  const src = url || fallback;

  if (fill) {
    return (
      <Image
        src={src}
        alt={alt}
        fill
        className={className}
        style={{ objectFit: "cover" }}
        unoptimized
      />
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      width={width}
      height={height}
      className={className}
      style={{ objectFit: "cover" }}
      unoptimized
    />
  );
}
