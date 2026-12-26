"use client";

import { useEffect, useRef } from "react";

export function GlobeMap() {
  const mapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let map: mapboxgl.Map | undefined;

    async function initMap() {
      const mapboxgl = (await import("mapbox-gl")).default;
      await import("mapbox-gl/dist/mapbox-gl.css");

      if (!mapRef.current) return;

      mapboxgl.accessToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? "";

      map = new mapboxgl.Map({
        container: mapRef.current,
        style: "mapbox://styles/mapbox/satellite-streets-v12",
        center: [0, 20],
        zoom: 1.5,
        projection: "globe",
        scrollZoom: false,
        interactive: false,
        attributionControl: false,
      });

      map.on("load", () => {
        map!.setFog({
          color: "rgb(186, 210, 235)",
          "high-color": "rgb(36, 92, 223)",
          "horizon-blend": 0.02,
          "star-intensity": 0.6,
        });

        let angle = 0;
        const rotate = () => {
          angle += 0.1;
          map!.setCenter([angle % 360, 20]);
          requestAnimationFrame(rotate);
        };
        requestAnimationFrame(rotate);
      });
    }

    initMap();

    return () => {
      map?.remove();
    };
  }, []);

  return <div ref={mapRef} className="absolute inset-0" />;
}
