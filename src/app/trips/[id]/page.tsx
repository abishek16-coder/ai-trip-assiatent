import type { Metadata } from "next";
import { TripPageClient } from "@/components/trip/trip-page-client";

export const metadata: Metadata = {
  title: "Trip plan",
  robots: { index: false, follow: false },
};

export default async function TripPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TripPageClient tripId={id} />;
}
