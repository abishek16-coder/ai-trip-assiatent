import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, Eye, FlaskConical, Info, MapPin, ShieldCheck, Sparkles, Users } from "lucide-react";
import { BudgetCard } from "@/components/trip/budget-card";
import { TripDays } from "@/components/trip/trip-days";
import { TripMap } from "@/components/trip/trip-map";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateRange, formatTimestamp } from "@/lib/dates";
import { getSharedTrip } from "@/lib/store";

// Reads the share token from the store at request time (never cached/static).
export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ token: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { token } = await params;
  const trip = await getSharedTrip(token).catch(() => null);
  if (!trip) {
    return { title: "Shared trip not found", robots: { index: false, follow: false } };
  }
  return {
    title: `${trip.title} — shared itinerary`,
    description: `A read-only ${trip.days.length}-day itinerary for ${trip.destination} shared from Roamwise.`,
    robots: { index: false, follow: false },
  };
}

export default async function SharedTripPage({ params }: PageProps) {
  const { token } = await params;
  let trip = null;
  try {
    trip = await getSharedTrip(token);
  } catch (error) {
    console.error("[share] Could not resolve share token:", error);
    trip = null;
  }
  if (!trip) notFound();

  const totalDays = trip.days.length;
  const activityInfo: Record<string, { time: string; cost: number }> = {};
  for (const day of trip.days) {
    day.activities.forEach((activity, index) => {
      activityInfo[`${day.day}:${index}`] = { time: activity.time, cost: activity.estimatedCost };
    });
  }
  const isSample = trip.source === "mock";

  return (
    <div className="relative flex-1">
      <div className="dotted-grid pointer-events-none absolute inset-0 -z-10 opacity-40" aria-hidden="true" />
      <div id="shared-trip" className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12" data-testid="shared-trip">
        <header className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="h-auto gap-1.5 border-primary/30 bg-background/70 px-2.5 py-1 text-xs font-medium">
              <Eye aria-hidden="true" /> Shared itinerary · read-only
            </Badge>
            {isSample ? (
              <Badge variant="outline" className="h-auto gap-1.5 border-chart-2/50 bg-chart-2/10 px-2.5 py-1 text-xs font-medium text-foreground">
                <FlaskConical aria-hidden="true" /> Sample itinerary
              </Badge>
            ) : (
              <Badge variant="secondary" className="h-auto gap-1.5 px-2.5 py-1 text-xs font-medium">
                <Sparkles aria-hidden="true" /> AI itinerary
              </Badge>
            )}
            <Badge
              variant={trip.budget.withinBudget ? "secondary" : "destructive"}
              className="h-auto px-2.5 py-1 text-xs font-medium"
            >
              {trip.budget.withinBudget ? "Within the trip budget" : "Over the trip budget"}
            </Badge>
          </div>

          <div>
            <h1 className="font-heading text-3xl font-semibold leading-tight text-balance sm:text-4xl">{trip.title}</h1>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">{trip.summary}</p>
          </div>

          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="size-4 text-chart-2" aria-hidden="true" />
              <span className="font-medium text-foreground">{trip.destination}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-4 text-chart-2" aria-hidden="true" />
              {formatDateRange(trip.startDate, trip.endDate)}
              <span>
                · {totalDays} day{totalDays === 1 ? "" : "s"}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Users className="size-4 text-chart-2" aria-hidden="true" />
              {trip.travellers} traveller{trip.travellers === 1 ? "" : "s"}
            </span>
          </div>
        </header>

        <div
          className="mt-5 flex items-start gap-2.5 rounded-xl border border-border bg-muted/40 px-4 py-3 text-xs leading-relaxed text-muted-foreground"
          data-testid="share-readonly-notice"
        >
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          <p>
            <span className="font-medium text-foreground">Read-only shared plan.</span> This link only shows the
            itinerary, map and estimated budget. It hides personal details (email, starting city, food notes and travel
            preferences). Booking requests and payments are not available from a shared link. Prices and timings are
            estimates, not confirmed reservations.
          </p>
        </div>

        <section className="mt-6" aria-label="Map of stops">
          <TripMap
            places={trip.places}
            skippedPlaces={trip.skippedPlaces}
            destination={trip.destination}
            startDate={trip.startDate}
            source={trip.source}
            activityInfo={activityInfo}
          />
        </section>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
          <section aria-label="Day-by-day itinerary" className="min-w-0">
            <h2 className="mb-4 text-2xl font-semibold">Day-by-day plan</h2>
            <TripDays
              days={trip.days}
              startDate={trip.startDate}
              places={trip.places}
              skippedPlaces={trip.skippedPlaces}
              daysTestId="shared-trip-days"
            />
          </section>

          <aside className="flex flex-col gap-5 lg:sticky lg:top-24">
            <BudgetCard budget={trip.budget} travellers={trip.travellers} />

            <div className="rounded-2xl border border-dashed border-border bg-background/60 p-5 text-sm">
              <p className="flex items-center gap-1.5 font-semibold text-foreground">
                <Info className="size-4 text-chart-2" aria-hidden="true" /> About this plan
              </p>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                Shared on {formatTimestamp(trip.createdAt)} from Roamwise. The owner of this link can revoke it at any
                time, after which this page will stop working.
              </p>
              <Button asChild className="mt-4 w-full" variant="outline">
                <Link href="/">Plan your own trip with Roamwise</Link>
              </Button>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
