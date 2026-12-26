"use client";

import { useEffect, useRef } from "react";
import type { Hotel, ItineraryDay } from "@/lib/schemas";

interface TripMapProps {
  hotels: Hotel[];
  itinerary: ItineraryDay[];
  centerLat: number;
  centerLng: number;
}

export function TripMap({ hotels, itinerary, centerLat, centerLng }: TripMapProps) {
  const mapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let map: mapboxgl.Map | undefined;

    async function init() {
      const mapboxgl = (await import("mapbox-gl")).default;
      await import("mapbox-gl/dist/mapbox-gl.css");

      if (!mapRef.current) return;
      mapboxgl.accessToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? "";

      map = new mapboxgl.Map({
        container: mapRef.current,
        style: "mapbox://styles/mapbox/streets-v12",
        center: [centerLng, centerLat],
        zoom: 11,
      });

      map.addControl(new mapboxgl.NavigationControl(), "top-right");

      map.on("load", () => {
        map!.flyTo({ center: [centerLng, centerLat], zoom: 12, duration: 2000 });

        hotels.forEach((hotel) => {
          const popup = new mapboxgl.Popup({ offset: 25 }).setHTML(`
            <div style="max-width:200px;">
              <strong>${hotel.name}</strong>
              <p style="margin:4px 0;font-size:12px;color:#666;">${hotel.address}</p>
              <p style="margin:0;font-size:12px;">⭐ ${hotel.rating} · ${hotel.priceRange}</p>
            </div>
          `);

          const el = document.createElement("div");
          el.style.cssText =
            "background:#1d4ed8;color:white;border-radius:50%;width:32px;height:32px;display:flex;align-items:center;justify-content:center;font-size:16px;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,0.3);";
          el.textContent = "🏨";

          new mapboxgl.Marker({ element: el })
            .setLngLat([hotel.lng, hotel.lat])
            .setPopup(popup)
            .addTo(map!);
        });

        itinerary.forEach((day) => {
          day.activities.forEach((act) => {
            const popup = new mapboxgl.Popup({ offset: 25 }).setHTML(`
              <div style="max-width:200px;">
                <strong>${act.name}</strong>
                <p style="margin:4px 0;font-size:12px;color:#666;">Day ${day.day}: ${day.theme}</p>
                <p style="margin:2px 0;font-size:12px;">🕐 ${act.bestTime}</p>
                <p style="margin:0;font-size:12px;">🎟️ ${act.ticketPrice}</p>
              </div>
            `);

            const el = document.createElement("div");
            el.style.cssText =
              "background:#16a34a;color:white;border-radius:50%;width:28px;height:28px;display:flex;align-items:center;justify-content:center;font-size:14px;cursor:pointer;box-shadow:0 2px 6px rgba(0,0,0,0.25);";
            el.textContent = "📍";

            new mapboxgl.Marker({ element: el })
              .setLngLat([act.lng, act.lat])
              .setPopup(popup)
              .addTo(map!);
          });
        });
      });
    }

    init();
    return () => map?.remove();
  }, [centerLat, centerLng, hotels, itinerary]);

  return <div ref={mapRef} className="w-full h-full rounded-xl overflow-hidden" />;
}
