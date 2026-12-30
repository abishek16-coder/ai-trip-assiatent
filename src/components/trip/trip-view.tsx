"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarCheck,
  CalendarDays,
  Copy,
  FlaskConical,
  Info,
  Link2,
  LoaderCircle,
  MapPin,
  Pencil,
  Printer,
  RefreshCw,
  Share2,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { BookingDialog } from "@/components/trip/booking-dialog";
import { BudgetCard } from "@/components/trip/budget-card";
import { DeleteTripDialog } from "@/components/trip/delete-trip-dialog";
import { DestinationPhoto } from "@/components/trip/destination-photo";
import { EditTripDialog } from "@/components/trip/edit-trip-dialog";
import { ShareDialog } from "@/components/trip/share-dialog";
import { TripDays } from "@/components/trip/trip-days";
import { TripMap } from "@/components/trip/trip-map";
import { TripWeather } from "@/components/trip/trip-weather";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/context/auth-context";
import { formatDateRange, formatTimestamp } from "@/lib/dates";
import {
  FOOD_PREFERENCE_LABELS,
  INTEREST_LABELS,
  STAY_PREFERENCE_LABELS,
  TRANSPORT_PREFERENCE_LABELS,
  TRAVEL_TYPE_LABELS,
} from "@/lib/options";
import { tripSchema, type Trip } from "@/lib/schemas";
import { formatInr } from "@/lib/utils";
import type { TripWeather as TripWeatherData } from "@/lib/weather";

type Notice = { kind: "success" | "error" | "info"; text: string };

/**
 * Owner view of a saved trip: itinerary, budget, map (added in the next step),
 * regenerate-a-day and print. Edit/share/booking actions plug into the header.
 */
export function TripView({
  initialTrip,
  initialWeather = null,
}: {
  initialTrip: Trip;
  initialWeather?: TripWeatherData | null;
}) {
  const { authedFetch } = useAuth();
  const router = useRouter();
  const [trip, setTrip] = useState<Trip>(initialTrip);
  const [regeneratingDay, setRegeneratingDay] = useState<number | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const busy = regeneratingDay !== null || duplicating;

  async function duplicateTrip() {
    if (busy) return;
    setDuplicating(true);
    setNotice(null);
    try {
      const response = await authedFetch(`/api/trips/${encodeURIComponent(trip.id)}/duplicate`, { method: "POST" });
      const payload = (await response.json().catch(() => null)) as { trip?: unknown; error?: string } | null;

      if (response.status === 401) {
        setNotice({ kind: "error", text: "Your session has expired. Please sign in again to duplicate this trip." });
        return;
      }
      if (response.status === 404) {
        setNotice({ kind: "error", text: "This trip no longer exists. It may have been deleted in another tab." });
        return;
      }
      const parsed = payload?.trip ? tripSchema.safeParse(payload.trip) : null;
      if (!response.ok || !parsed?.success) {
        if (parsed && !parsed.success) console.error("[trip] duplicate returned invalid trip", parsed.error.issues[0]);
        setNotice({ kind: "error", text: payload?.error ?? "Could not duplicate this trip right now. Please try again." });
        return;
      }
      router.push(`/trips/${parsed.data.id}`);
    } catch (error) {
      console.error("[trip] duplicate failed", error);
      setNotice({ kind: "error", text: "Network error — check your connection and try again." });
    } finally {
      setDuplicating(false);
    }
  }

  const isSample = trip.source === "mock";
  const totalDays = trip.days.length;

  const activityInfo = useMemo(() => {
    const info: Record<string, { time: string; cost: number }> = {};
    for (const day of trip.days) {
      day.activities.forEach((activity, index) => {
        info[`${day.day}:${index}`] = { time: activity.time, cost: activity.estimatedCost };
      });
    }
    return info;
  }, [trip.days]);

  async function regenerateDay(dayNumber: number) {
    if (regeneratingDay !== null) return;
    setRegeneratingDay(dayNumber);
    setNotice(null);
    try {
      const response = await authedFetch(`/api/trips/${trip.id}/regenerate`, {
        method: "POST",
        body: JSON.stringify({ day: dayNumber }),
      });
      const payload = (await response.json().catch(() => null)) as { trip?: Trip; error?: string } | null;
      if (!response.ok || !payload?.trip) {
        setNotice({
          kind: "error",
          text: payload?.error ?? "Could not regenerate that day right now. Please try again in a moment.",
        });
        return;
      }
      setTrip(payload.trip);
      setNotice({
        kind: "success",
        text: `Day ${dayNumber} was replaced with fresh ideas. Every other day is unchanged.`,
      });
    } catch (error) {
      console.error("[trip] regenerate failed", error);
      setNotice({ kind: "error", text: "Network error — check your connection and try again." });
    } finally {
      setRegeneratingDay(null);
    }
  }

  return (
    <div className="relative flex-1">
      <div className="atlas-grid pointer-events-none absolute inset-x-0 top-0 -z-10 h-[360px] opacity-40" aria-hidden="true" />
      <div className="container-page py-7 sm:py-10">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
          <Button asChild variant="ghost" size="sm" className="-ml-2 h-8 px-2 text-muted-foreground">
            <Link href="/trips">
              <ArrowLeft aria-hidden="true" /> All my trips
            </Link>
          </Button>
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 px-3"
              onClick={() => setEditing(true)}
              disabled={busy}
              data-testid="edit-trip-open"
            >
              <Pencil aria-hidden="true" /> Edit
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 px-3"
              onClick={() => void duplicateTrip()}
              disabled={busy}
              data-testid="duplicate-trip"
            >
              {duplicating ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Copy aria-hidden="true" />}
              {duplicating ? "Duplicating…" : "Duplicate"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 px-3"
              onClick={() => setSharing(true)}
              disabled={busy}
              data-testid="share-trip-open"
            >
              <Share2 aria-hidden="true" /> Share
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-9 px-3 text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={() => setDeleting(true)}
              disabled={busy}
              data-testid="delete-trip-open"
            >
              <Trash2 aria-hidden="true" /> Delete
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 px-3"
              onClick={() => window.print()}
              data-testid="print-trip"
            >
              <Printer aria-hidden="true" /> Print / save PDF
            </Button>
          </div>
        </div>

        {/* Header */}
        <header className="mt-5 flex flex-col gap-4">
          <DestinationPhoto destination={trip.input.destination} variant="banner" allowShuffle />
          <div className="flex flex-wrap items-center gap-2">
            {isSample ? (
              <Badge variant="outline" className="h-auto gap-1.5 border-accent/70 bg-amber-soft/60 px-2.5 py-1 text-xs font-medium text-foreground">
                <FlaskConical aria-hidden="true" /> Sample itinerary · no AI key used
              </Badge>
            ) : (
              <Badge variant="secondary" className="h-auto gap-1.5 px-2.5 py-1 text-xs font-medium">
                <Sparkles aria-hidden="true" /> AI itinerary
              </Badge>
            )}
            {trip.shareToken ? (
              <button
                type="button"
                onClick={() => setSharing(true)}
                className="inline-flex h-auto items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-foreground/30 hover:bg-muted focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
                data-testid="share-active-badge"
                title="Manage share link"
              >
                <Link2 className="size-3.5 text-primary" aria-hidden="true" /> Share link active
              </button>
            ) : null}
            <Badge
              variant={trip.budget.withinBudget ? "secondary" : "destructive"}
              className="h-auto px-2.5 py-1 text-xs font-medium"
              data-testid="trip-budget-badge"
            >
              {trip.budget.withinBudget
                ? `Within budget · ${formatInr(trip.budget.remaining)} spare`
                : `Over budget by ${formatInr(trip.budget.overBy)}`}
            </Badge>
          </div>

          <div>
            <h1 className="type-h2 text-balance" data-testid="trip-title">
              {trip.title}
            </h1>
            <p className="measure mt-3 text-[15px] leading-relaxed text-muted-foreground sm:text-base">{trip.summary}</p>
          </div>

          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="size-4 text-primary" aria-hidden="true" />
              <span className="font-medium text-foreground">{trip.input.destination}</span>
              <span className="text-muted-foreground">(from {trip.input.startCity})</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-4 text-primary" aria-hidden="true" />
              {formatDateRange(trip.input.startDate, trip.input.endDate)}
              <span className="text-muted-foreground">
                · {totalDays} day{totalDays === 1 ? "" : "s"}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Users className="size-4 text-primary" aria-hidden="true" />
              {trip.input.travellers} traveller{trip.input.travellers === 1 ? "" : "s"}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            Saved {formatTimestamp(trip.createdAt)} · last updated {formatTimestamp(trip.updatedAt)}
          </p>
        </header>

        {/* Notices */}
        <div className="mt-5 flex flex-col gap-2 print:hidden">
          {isSample ? (
            <div
              className="flex items-start gap-2.5 rounded-xl border border-dashed border-accent/70 bg-amber-soft/50 px-4 py-3 text-xs leading-relaxed"
              data-testid="sample-itinerary-notice"
            >
              <FlaskConical className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
              <p>
                <span className="font-semibold">This is sample data.</span> No working AI provider was available, so this
                itinerary was generated from a built-in template. Activity names, costs and map pins are illustrative.
                Add a valid <code className="rounded bg-background/70 px-1 font-mono">GEMINI_API_KEY</code> (optionally{" "}
                <code className="rounded bg-background/70 px-1 font-mono">GEMINI_MODEL</code>) to get a personalised plan.
              </p>
            </div>
          ) : (
            <div className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/40 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p>
                Generated by AI from your preferences. Prices, opening times and durations are estimates — double-check
                anything important before you travel. Nothing here is a booking or availability guarantee.
              </p>
            </div>
          )}

          {regeneratingDay !== null ? (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl border border-border bg-secondary px-4 py-3 text-sm text-secondary-foreground"
              data-testid="regenerating-status"
            >
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              Re-planning day {regeneratingDay} with fresh ideas and updating its map pins… this can take up to 30 seconds.
            </div>
          ) : null}

          {notice ? (
            <div
              role={notice.kind === "error" ? "alert" : "status"}
              className={`rounded-xl border px-4 py-3 text-sm ${
                notice.kind === "error"
                  ? "border-destructive/30 bg-destructive/10 text-destructive"
                  : "border-border bg-card text-foreground"
              }`}
              data-testid="trip-notice"
            >
              {notice.text}
            </div>
          ) : null}
        </div>

        {/* Body: 8-column itinerary + 4-column sticky booking summary */}
        <div className="mt-8 grid-12 lg:items-start">
          <div className="col-span-4 flex min-w-0 flex-col gap-6 md:col-span-8 lg:col-span-8">
            {/* Map */}
            <section aria-label="Map of stops">
              <TripMap
                places={trip.places}
                skippedPlaces={trip.skippedPlaces}
                routes={trip.routes ?? []}
                destination={trip.input.destination}
                startDate={trip.input.startDate}
                source={trip.source}
                activityInfo={activityInfo}
              />
            </section>

            <section aria-label="Day-by-day itinerary" className="min-w-0">
              <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="eyebrow flex items-center gap-3 text-muted-foreground">
                    <span className="h-px w-7 bg-accent" aria-hidden="true" />
                    The itinerary
                  </p>
                  <h2 className="type-h3 mt-2">Day-by-day plan</h2>
                </div>
                <span className="text-xs text-muted-foreground print:hidden">
                  Not happy with a day? Regenerate just that day.
                </span>
              </div>

              <TripDays
                days={trip.days}
                startDate={trip.input.startDate}
                places={trip.places}
                skippedPlaces={trip.skippedPlaces}
                regeneratingDay={regeneratingDay}
                renderDayAction={(day) => (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-9 px-3 print:hidden"
                    onClick={() => void regenerateDay(day.day)}
                    disabled={regeneratingDay !== null}
                    data-testid={`regenerate-day-${day.day}`}
                    aria-label={`Regenerate day ${day.day}`}
                  >
                    {regeneratingDay === day.day ? (
                      <LoaderCircle className="animate-spin" aria-hidden="true" />
                    ) : (
                      <RefreshCw aria-hidden="true" />
                    )}
                    {regeneratingDay === day.day ? "Regenerating…" : "Regenerate day"}
                  </Button>
                )}
              />
            </section>
          </div>

          <aside
            className="col-span-4 flex flex-col gap-5 md:col-span-8 lg:sticky lg:top-24 lg:col-span-4 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto lg:overscroll-contain lg:pr-1 lg:[scrollbar-width:thin] print:static"
            aria-label="Budget, weather and trip brief"
            tabIndex={0}
          >
            {/* Booking request call-to-action */}
            <div
              className="rounded-2xl border border-accent/70 bg-amber-soft/45 p-5 print:hidden"
              data-testid="booking-cta"
            >
              <div className="flex items-start gap-3">
                <span
                  className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground"
                  aria-hidden="true"
                >
                  <CalendarCheck className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="eyebrow text-muted-foreground">Booking request</p>
                  <p className="mt-1 font-heading text-xl font-semibold leading-snug text-balance">
                    Like this plan? Send a request.
                  </p>
                </div>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                Request only — not a confirmed booking and no payment is taken. You get a reference ID, and the travel
                desk replies to you directly.
              </p>
              <Button
                type="button"
                size="lg"
                className="mt-4 h-11 w-full px-5"
                onClick={() => setBookingOpen(true)}
                data-testid="open-booking"
              >
                <CalendarCheck aria-hidden="true" /> Request booking
              </Button>
            </div>

            <BudgetCard budget={trip.budget} travellers={trip.input.travellers} />

            <TripWeather weather={initialWeather} />

            <Card className="gap-0 rounded-2xl border border-border/80 py-0">
              <CardHeader className="border-b border-border/70 px-5 py-4">
                <CardTitle className="font-heading text-lg font-semibold">Trip brief</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3.5 px-5 py-4 text-sm">
                <BriefRow label="Travel style" value={TRAVEL_TYPE_LABELS[trip.input.travelType]} />
                <BriefRow
                  label="Interests"
                  value={trip.input.interests.map((interest) => INTEREST_LABELS[interest]).join(", ")}
                />
                <BriefRow label="Food" value={FOOD_PREFERENCE_LABELS[trip.input.foodPreference]} />
                {trip.input.cuisineNotes ? <BriefRow label="Food notes" value={trip.input.cuisineNotes} /> : null}
                <BriefRow label="Stay" value={STAY_PREFERENCE_LABELS[trip.input.stayPreference]} />
                <BriefRow label="Local transport" value={TRANSPORT_PREFERENCE_LABELS[trip.input.transportPreference]} />
              </CardContent>
            </Card>
          </aside>
        </div>
      </div>

      {editing ? (
        <EditTripDialog
          trip={trip}
          onClose={() => setEditing(false)}
          onSaved={(updated) => {
            setTrip(updated);
            setEditing(false);
            setNotice({
              kind: "success",
              text: `Changes saved. Budget totals were recalculated for ${updated.input.travellers} traveller${
                updated.input.travellers === 1 ? "" : "s"
              }.`,
            });
          }}
        />
      ) : null}

      {sharing ? (
        <ShareDialog
          trip={trip}
          onClose={() => setSharing(false)}
          onShareChange={(patch) => {
            setTrip((current) => ({ ...current, ...patch }));
          }}
        />
      ) : null}

      {bookingOpen ? (
        <BookingDialog
          trip={trip}
          onClose={() => setBookingOpen(false)}
          onBooked={(booking, emailWarning) => {
            const emailFailed =
              booking.status === "email_failed" || booking.emailStatus === "failed" || Boolean(emailWarning);
            if (emailFailed) {
              setNotice({
                kind: "error",
                text: `Booking request ${booking.referenceId} was saved, but the notification email could not be sent automatically. Keep this reference ID and contact the travel desk directly.`,
              });
            } else if (booking.emailStatus === "mock") {
              setNotice({
                kind: "success",
                text: `Booking request ${booking.referenceId} saved (demo mode: the notification email was logged on the server, not sent). Request only — not a confirmed booking or payment.`,
              });
            } else {
              setNotice({
                kind: "success",
                text: `Booking request ${booking.referenceId} sent to the travel desk. Request only — not a confirmed booking or payment.`,
              });
            }
          }}
        />
      ) : null}

      {deleting ? (
        <DeleteTripDialog
          trip={{ id: trip.id, title: trip.title }}
          hasShareLink={Boolean(trip.shareToken)}
          onClose={() => setDeleting(false)}
          onDeleted={() => {
            setDeleting(false);
            router.push("/trips");
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}

function BriefRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-border/60 pb-2.5 last:border-b-0 last:pb-0">
      <span className="eyebrow text-[10px] text-muted-foreground">{label}</span>
      <span className="leading-snug text-foreground">{value}</span>
    </div>
  );
}
