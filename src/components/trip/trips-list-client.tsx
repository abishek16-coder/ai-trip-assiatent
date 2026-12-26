"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  Compass,
  Copy,
  FlaskConical,
  Link2,
  LoaderCircle,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Ticket,
  Trash2,
  TriangleAlert,
  Users,
} from "lucide-react";
import { DeleteTripDialog } from "@/components/trip/delete-trip-dialog";
import { EditTripDialog } from "@/components/trip/edit-trip-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAuth } from "@/context/auth-context";
import { formatDateRange, formatTimestamp } from "@/lib/dates";
import { tripSchema, type Trip } from "@/lib/schemas";
import { formatInr } from "@/lib/utils";

type ListState =
  | { key: string; reload: number; status: "ready"; trips: Trip[] }
  | { key: string; reload: number; status: "error"; message: string; needsSignIn?: boolean };

type Notice = { kind: "success" | "error"; text: string };

/**
 * "My trips" list: loads the signed-in user's saved trips, then lets them
 * open, edit, duplicate (as a new trip without the share link) or delete.
 */
export function TripsListClient() {
  const { user, loading, authedFetch } = useAuth();
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState<ListState | null>(null);
  const [editingTrip, setEditingTrip] = useState<Trip | null>(null);
  const [deletingTrip, setDeletingTrip] = useState<Trip | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const key = user.uid;

    (async () => {
      try {
        const response = await authedFetch("/api/trips");
        if (cancelled) return;

        if (response.status === 401) {
          setResult({
            key,
            reload,
            status: "error",
            message: "Your session has expired or you are not signed in. Please sign in again to see your trips.",
            needsSignIn: true,
          });
          return;
        }

        const payload = (await response.json().catch(() => null)) as { trips?: unknown; error?: string } | null;
        if (!response.ok || !Array.isArray(payload?.trips)) {
          setResult({
            key,
            reload,
            status: "error",
            message: payload?.error ?? "Could not load your trips right now. Please try again.",
          });
          return;
        }

        const trips: Trip[] = [];
        let ignored = 0;
        for (const raw of payload.trips) {
          const parsed = tripSchema.safeParse(raw);
          if (parsed.success) trips.push(parsed.data);
          else ignored += 1;
        }
        if (ignored > 0) console.warn(`[trips] Ignored ${ignored} malformed trip record(s) from the server.`);
        setResult({ key, reload, status: "ready", trips });
      } catch (error) {
        if (cancelled) return;
        console.error("[trips] load failed", error);
        setResult({
          key,
          reload,
          status: "error",
          message: "Network error — check your connection and try again.",
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user, reload, authedFetch]);

  function mutateTrips(updater: (trips: Trip[]) => Trip[]) {
    setResult((previous) =>
      previous && previous.status === "ready" ? { ...previous, trips: updater(previous.trips) } : previous,
    );
  }

  async function handleDuplicate(trip: Trip) {
    if (duplicatingId !== null) return;
    setDuplicatingId(trip.id);
    setNotice(null);
    try {
      const response = await authedFetch(`/api/trips/${encodeURIComponent(trip.id)}/duplicate`, { method: "POST" });
      const payload = (await response.json().catch(() => null)) as { trip?: unknown; error?: string } | null;

      if (response.status === 401) {
        setNotice({ kind: "error", text: "Your session has expired. Please sign in again to duplicate a trip." });
        return;
      }
      if (response.status === 404) {
        mutateTrips((trips) => trips.filter((item) => item.id !== trip.id));
        setNotice({
          kind: "error",
          text: `“${trip.title}” no longer exists — it may have been deleted in another tab, so it was removed from this list.`,
        });
        return;
      }
      const parsed = payload?.trip ? tripSchema.safeParse(payload.trip) : null;
      if (!response.ok || !parsed?.success) {
        if (parsed && !parsed.success) console.error("[trips] duplicate returned invalid trip", parsed.error.issues[0]);
        setNotice({
          kind: "error",
          text: payload?.error ?? "Could not duplicate this trip right now. Please try again.",
        });
        return;
      }
      const copy = parsed.data;
      mutateTrips((trips) => [copy, ...trips.filter((item) => item.id !== copy.id)]);
      setNotice({
        kind: "success",
        text: `“${trip.title}” was duplicated as “${copy.title}”. The copy is at the top of your list — it has the same itinerary and budget adjustments, but no share link.`,
      });
    } catch (error) {
      console.error("[trips] duplicate failed", error);
      setNotice({ kind: "error", text: "Network error — check your connection and try again." });
    } finally {
      setDuplicatingId(null);
    }
  }

  if (loading) return <TripsSkeleton label="Loading your trips…" />;

  if (!user) {
    return (
      <StateCard
        icon={<Compass className="size-6" aria-hidden="true" />}
        title="Sign in to see your trips"
        message="Your saved itineraries live in your account. Sign in and we will bring you right back to your travel atlas."
        testId="trips-signin-gate"
        actions={
          <>
            <Button asChild size="lg" className="h-11 px-5">
              <Link href="/login?next=%2Ftrips">Sign in</Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="h-11 px-5">
              <Link href="/">Back to home</Link>
            </Button>
          </>
        }
      />
    );
  }

  const current = result && result.key === user.uid && result.reload === reload ? result : null;

  if (!current) return <TripsSkeleton label="Loading your trips…" />;

  if (current.status === "error") {
    return (
      <StateCard
        icon={<TriangleAlert className="size-6" aria-hidden="true" />}
        title="We couldn't load your trips"
        message={current.message}
        testId="trips-error"
        actions={
          current.needsSignIn ? (
            <>
              <Button asChild size="lg" className="h-11 px-5">
                <Link href="/login?next=%2Ftrips">Sign in again</Link>
              </Button>
              <Button asChild variant="outline" size="lg" className="h-11 px-5">
                <Link href="/">Back to home</Link>
              </Button>
            </>
          ) : (
            <>
              <Button type="button" size="lg" className="h-11 px-5" onClick={() => setReload((value) => value + 1)}>
                <RefreshCw aria-hidden="true" /> Try again
              </Button>
              <Button asChild variant="outline" size="lg" className="h-11 px-5">
                <Link href="/plan">Plan a new trip</Link>
              </Button>
            </>
          )
        }
      />
    );
  }

  const trips = current.trips;

  return (
    <div className="relative flex-1">
      <div className="dotted-grid pointer-events-none absolute inset-0 -z-10 opacity-40" aria-hidden="true" />
      <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-chart-2">Your travel atlas</p>
            <h1 className="mt-1.5 font-heading text-3xl font-semibold leading-tight sm:text-4xl">My trips</h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
              {trips.length === 0
                ? "Every trip you generate is saved here so you can come back, tweak it, share it or print it."
                : `${trips.length} saved trip${trips.length === 1 ? "" : "s"} on your account. Open one to regenerate a day, edit the budget, share a read-only link or request bookings.`}
            </p>
          </div>
          <Button asChild size="lg" className="h-11 shrink-0 self-start px-5 sm:self-auto">
            <Link href="/plan" data-testid="new-trip-link">
              <Plus aria-hidden="true" /> Plan a new trip
            </Link>
          </Button>
        </header>

        <div className="mt-6 flex flex-col gap-3" aria-live="polite">
          {notice ? (
            <div
              role={notice.kind === "error" ? "alert" : "status"}
              className={`rounded-xl border px-4 py-3 text-sm leading-relaxed ${
                notice.kind === "error"
                  ? "border-destructive/30 bg-destructive/10 text-destructive"
                  : "border-chart-1/35 bg-chart-1/10 text-foreground"
              }`}
              data-testid="trips-notice"
            >
              {notice.text}
            </div>
          ) : null}
        </div>

        {trips.length === 0 ? (
          <div
            className="mt-7 overflow-hidden rounded-2xl border border-dashed border-border bg-card paper-shadow"
            data-testid="trips-empty"
          >
            <div className="map-grid flex flex-col items-center gap-3 border-b border-border/70 px-6 py-12 text-center">
              <span className="flex size-16 items-center justify-center rounded-2xl bg-background text-primary ring-1 ring-border">
                <Ticket className="size-7" aria-hidden="true" />
              </span>
              <h2 className="font-heading text-2xl font-semibold">No trips yet</h2>
              <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
                Tell Roamwise where you are dreaming of, how long you have and what you enjoy. In under a minute you
                will have a day-by-day plan, a map of the stops and a budget breakdown — even without any API keys
                (sample mode).
              </p>
              <Button asChild size="lg" className="mt-2 h-11 px-5">
                <Link href="/plan" data-testid="empty-plan-link">
                  <Plus aria-hidden="true" /> Plan your first trip
                </Link>
              </Button>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-1.5 px-6 py-4 text-xs text-muted-foreground">
              <span>✓ Prices and timings marked as estimates</span>
              <span>✓ Budget totals calculated in code</span>
              <span>✓ Private to your account until you share</span>
            </div>
          </div>
        ) : (
          <ul className="mt-7 grid gap-5 md:grid-cols-2" data-testid="trips-list">
            {trips.map((trip) => {
              const isSample = trip.source === "mock";
              const totalDays = trip.days.length;
              const copying = duplicatingId === trip.id;
              return (
                <li key={trip.id} className="min-w-0">
                  <Card
                    className="h-full gap-0 rounded-2xl border border-border/80 py-0 paper-shadow"
                    data-testid={`trip-card-${trip.id}`}
                  >
                    <div className="flex h-full flex-col gap-4 p-5 sm:p-6">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isSample ? (
                          <Badge
                            variant="outline"
                            className="h-auto gap-1.5 border-chart-2/50 bg-chart-2/10 px-2.5 py-1 text-[11px] font-medium text-foreground"
                          >
                            <FlaskConical aria-hidden="true" /> Sample itinerary
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className="h-auto gap-1.5 px-2.5 py-1 text-[11px] font-medium">
                            <Sparkles aria-hidden="true" /> AI itinerary
                          </Badge>
                        )}
                        <Badge
                          variant={trip.budget.withinBudget ? "secondary" : "destructive"}
                          className="h-auto px-2.5 py-1 text-[11px] font-medium"
                        >
                          {trip.budget.withinBudget
                            ? `Within budget · ${formatInr(trip.budget.remaining)} spare`
                            : `Over budget by ${formatInr(trip.budget.overBy)}`}
                        </Badge>
                        {trip.shareToken ? (
                          <Badge
                            variant="outline"
                            className="h-auto gap-1.5 border-primary/30 bg-primary/5 px-2.5 py-1 text-[11px] font-medium text-foreground"
                          >
                            <Link2 className="text-primary" aria-hidden="true" /> Share link active
                          </Badge>
                        ) : null}
                      </div>

                      <div className="min-w-0">
                        <h2 className="font-heading text-2xl font-semibold leading-snug text-balance">
                          <Link
                            href={`/trips/${trip.id}`}
                            className="rounded-sm outline-none transition-colors hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50"
                            data-testid="trip-card-title"
                          >
                            {trip.title}
                          </Link>
                        </h2>
                        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                          {trip.summary}
                        </p>
                      </div>

                      <dl className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                        <div className="inline-flex items-center gap-1.5">
                          <MapPin className="size-3.5 text-chart-2" aria-hidden="true" />
                          <dt className="sr-only">Destination</dt>
                          <dd className="font-medium text-foreground">{trip.input.destination}</dd>
                        </div>
                        <div className="inline-flex items-center gap-1.5">
                          <CalendarDays className="size-3.5 text-chart-2" aria-hidden="true" />
                          <dt className="sr-only">Dates</dt>
                          <dd>
                            {formatDateRange(trip.input.startDate, trip.input.endDate)} · {totalDays} day
                            {totalDays === 1 ? "" : "s"}
                          </dd>
                        </div>
                        <div className="inline-flex items-center gap-1.5">
                          <Users className="size-3.5 text-chart-2" aria-hidden="true" />
                          <dt className="sr-only">Travellers</dt>
                          <dd>
                            {trip.input.travellers} traveller{trip.input.travellers === 1 ? "" : "s"}
                          </dd>
                        </div>
                      </dl>

                      <div className="grid grid-cols-2 gap-3 rounded-xl border border-border/70 bg-muted/40 px-3.5 py-3 text-xs">
                        <div>
                          <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                            Estimated total
                          </p>
                          <p className="mt-0.5 font-mono text-sm font-semibold text-foreground">
                            {formatInr(trip.budget.totalEstimatedCost)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                            Per person · {trip.input.travellers}
                          </p>
                          <p className="mt-0.5 font-mono text-sm font-semibold text-foreground">
                            {formatInr(trip.budget.perPersonCost)}
                          </p>
                        </div>
                      </div>

                      <div className="mt-auto flex flex-col gap-2 border-t border-border/70 pt-4">
                        <Button asChild size="lg" className="h-10 w-full px-4">
                          <Link href={`/trips/${trip.id}`} data-testid="trip-open">
                            Open trip <ArrowRight aria-hidden="true" />
                          </Link>
                        </Button>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-9 flex-1 px-3"
                            onClick={() => {
                              setNotice(null);
                              setEditingTrip(trip);
                            }}
                            disabled={duplicatingId !== null}
                            data-testid="trip-edit"
                          >
                            <Pencil aria-hidden="true" /> Edit
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-9 flex-1 px-3"
                            onClick={() => void handleDuplicate(trip)}
                            disabled={duplicatingId !== null}
                            data-testid="trip-duplicate"
                          >
                            {copying ? (
                              <LoaderCircle className="animate-spin" aria-hidden="true" />
                            ) : (
                              <Copy aria-hidden="true" />
                            )}
                            {copying ? "Copying…" : "Duplicate"}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-9 px-3 text-destructive hover:bg-destructive/10 hover:text-destructive"
                            onClick={() => {
                              setNotice(null);
                              setDeletingTrip(trip);
                            }}
                            disabled={duplicatingId !== null}
                            data-testid="trip-delete"
                            aria-label={`Delete ${trip.title}`}
                          >
                            <Trash2 aria-hidden="true" /> Delete
                          </Button>
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          Saved {formatTimestamp(trip.createdAt)}
                        </p>
                      </div>
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {editingTrip ? (
        <EditTripDialog
          trip={editingTrip}
          onClose={() => setEditingTrip(null)}
          onSaved={(updated) => {
            mutateTrips((items) => items.map((item) => (item.id === updated.id ? updated : item)));
            setEditingTrip(null);
            setNotice({
              kind: "success",
              text: `“${updated.title}” was updated and its budget totals were recalculated.`,
            });
          }}
        />
      ) : null}

      {deletingTrip ? (
        <DeleteTripDialog
          trip={{ id: deletingTrip.id, title: deletingTrip.title }}
          hasShareLink={Boolean(deletingTrip.shareToken)}
          onClose={() => setDeletingTrip(null)}
          onDeleted={() => {
            const removed = deletingTrip;
            mutateTrips((items) => items.filter((item) => item.id !== removed.id));
            setDeletingTrip(null);
            setNotice({
              kind: "success",
              text: `“${removed.title}” was deleted${removed.shareToken ? " and its share link was revoked" : ""}.`,
            });
          }}
        />
      ) : null}
    </div>
  );
}

function StateCard({
  icon,
  title,
  message,
  actions,
  testId,
}: {
  icon: React.ReactNode;
  title: string;
  message: string;
  actions: React.ReactNode;
  testId?: string;
}) {
  return (
    <div className="relative flex-1">
      <div className="dotted-grid pointer-events-none absolute inset-0 -z-10 opacity-40" aria-hidden="true" />
      <div
        className="mx-auto flex w-full max-w-lg flex-col items-center px-4 py-16 text-center sm:py-24"
        data-testid={testId}
      >
        <span className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">{icon}</span>
        <h1 className="mt-5 font-heading text-3xl font-semibold">{title}</h1>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">{message}</p>
        <div className="mt-7 flex flex-col gap-3 sm:flex-row">{actions}</div>
      </div>
    </div>
  );
}

function TripsSkeleton({ label }: { label: string }) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12" role="status" aria-live="polite" data-testid="trips-loading">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> {label}
      </div>
      <div className="mt-6 space-y-3" aria-hidden="true">
        <div className="h-3 w-32 animate-pulse rounded-md bg-muted" />
        <div className="h-10 w-52 animate-pulse rounded-lg bg-muted" />
        <div className="h-4 w-full max-w-xl animate-pulse rounded-md bg-muted" />
      </div>
      <div className="mt-8 grid gap-5 md:grid-cols-2" aria-hidden="true">
        {[0, 1].map((index) => (
          <div key={index} className="flex flex-col gap-4 rounded-2xl border border-border/70 bg-card p-6">
            <div className="flex gap-2">
              <div className="h-5 w-28 animate-pulse rounded-full bg-muted" />
              <div className="h-5 w-32 animate-pulse rounded-full bg-muted" />
            </div>
            <div className="h-7 w-3/4 animate-pulse rounded-md bg-muted" />
            <div className="h-4 w-full animate-pulse rounded-md bg-muted" />
            <div className="h-4 w-2/3 animate-pulse rounded-md bg-muted" />
            <div className="h-16 w-full animate-pulse rounded-xl bg-muted" />
            <div className="h-10 w-full animate-pulse rounded-lg bg-muted" />
          </div>
        ))}
      </div>
    </div>
  );
}
