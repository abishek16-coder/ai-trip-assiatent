import type { Metadata } from "next";
import { TripsListClient } from "@/components/trip/trips-list-client";

export const metadata: Metadata = {
  title: "My trips",
  description: "Saved AI trip plans on your Roamwise account — open, edit, duplicate, share or delete them.",
};

export default function TripsPage() {
  return <TripsListClient />;
}
