"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Compass, LoaderCircle, MapPin, RefreshCw, TriangleAlert } from "lucide-react";
import { TripView } from "@/components/trip/trip-view";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/auth-context";
import { tripSchema, type Trip } from "@/lib/schemas";
import { tripWeatherSchema, type TripWeather } from "@/lib/weather";

type FetchResult =
  | { key: string; reload: number; status: "ready"; trip: Trip; weather: TripWeather | null }
  | { key: string; reload: number; status: "not_found" }
  | { key: string; reload: number; status: "error"; message: string; needsSignIn?: boolean };

/**
 * Loads one saved trip for the signed-in owner and handles the loading,
 * signed-out, not-found and error states.
 */
export function TripPageClient({ tripId }: { tripId: string }) {
  const { user, loading, authedFetch } = useAuth();
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState<FetchResult | null>(null);

  const requestKey = user ? `${user.uid}:${tripId}` : "";

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const key = `${user.uid}:${tripId}`;

    (async () => {
      try {
        const response = await authedFetch(`/api/trips/${encodeURIComponent(tripId)}`);
        if (cancelled) return;

        if (response.status === 404) {
          setResult({ key, reload, status: "not_found" });
          return;
        }
        if (response.status === 401) {
          setResult({
            key,
            reload,
            status: "error",
            message: "Your session has expired or you are not signed in. Please sign in again to open this trip.",
            needsSignIn: true,
          });
          return;
        }

        const payload = (await response.json().catch(() => null)) as
          | { trip?: unknown; weather?: unknown; error?: string }
          | null;
        if (!response.ok || !payload?.trip) {
          setResult({
            key,
            reload,
            status: "error",
            message: payload?.error ?? "Could not load this trip right now. Please try again.",
          });
          return;
        }

        const parsed = tripSchema.safeParse(payload.trip);
        if (!parsed.success) {
          console.error("[trip] Saved trip failed validation:", parsed.error.issues.slice(0, 3));
          setResult({
            key,
            reload,
            status: "error",
            message: "This trip's saved data could not be read. Try regenerating it from My trips.",
          });
          return;
        }
        const weatherParsed = payload.weather ? tripWeatherSchema.safeParse(payload.weather) : null;
        setResult({
          key,
          reload,
          status: "ready",
          trip: parsed.data,
          weather: weatherParsed?.success ? weatherParsed.data : null,
        });
      } catch (error) {
        if (cancelled) return;
        console.error("[trip] load failed", error);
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
  }, [user, tripId, reload, authedFetch]);

  if (loading) return <TripSkeleton label="Loading your trip…" />;

  if (!user) {
    return (
      <TripStateCard
        icon={<Compass className="size-6" aria-hidden="true" />}
        title="Sign in to open this trip"
        message="Trips are private to the account that created them. Sign in and we will bring you right back here."
        actions={
          <>
            <Button asChild size="lg" className="h-11 px-5">
              <Link href={`/login?next=${encodeURIComponent(`/trips/${tripId}`)}`}>Sign in</Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="h-11 px-5">
              <Link href="/">Back to home</Link>
            </Button>
          </>
        }
      />
    );
  }

  const current = result && result.key === requestKey && result.reload === reload ? result : null;

  if (!current) return <TripSkeleton label="Loading your trip…" />;

  if (current.status === "not_found") {
    return (
      <TripStateCard
        icon={<MapPin className="size-6" aria-hidden="true" />}
        title="Trip not found"
        message="This trip does not exist, was deleted, or belongs to a different account."
        testId="trip-not-found"
        actions={
          <>
            <Button asChild size="lg" className="h-11 px-5">
              <Link href="/trips">Go to my trips</Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="h-11 px-5">
              <Link href="/plan">Plan a new trip</Link>
            </Button>
          </>
        }
      />
    );
  }

  if (current.status === "error") {
    return (
      <TripStateCard
        icon={<TriangleAlert className="size-6" aria-hidden="true" />}
        title="We couldn't load this trip"
        message={current.message}
        testId="trip-load-error"
        actions={
          current.needsSignIn ? (
            <>
              <Button asChild size="lg" className="h-11 px-5">
                <Link href={`/login?next=${encodeURIComponent(`/trips/${tripId}`)}`}>Sign in again</Link>
              </Button>
              <Button asChild variant="outline" size="lg" className="h-11 px-5">
                <Link href="/trips">My trips</Link>
              </Button>
            </>
          ) : (
            <>
              <Button type="button" size="lg" className="h-11 px-5" onClick={() => setReload((value) => value + 1)}>
                <RefreshCw aria-hidden="true" /> Try again
              </Button>
              <Button asChild variant="outline" size="lg" className="h-11 px-5">
                <Link href="/trips">Back to my trips</Link>
              </Button>
            </>
          )
        }
      />
    );
  }

  return <TripView key={current.trip.id} initialTrip={current.trip} initialWeather={current.weather} />;
}

function TripStateCard({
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
      <div className="atlas-grid pointer-events-none absolute inset-x-0 top-0 -z-10 h-[360px] opacity-40" aria-hidden="true" />
      <div
        className="container-page flex min-h-[60vh] flex-col items-center justify-center py-16 text-center sm:py-24"
        data-testid={testId}
      >
        <span className="flex size-14 items-center justify-center rounded-full border border-border bg-card text-primary">
          {icon}
        </span>
        <h1 className="type-h3 mt-6">{title}</h1>
        <p className="measure mt-3 text-[15px] leading-relaxed text-muted-foreground">{message}</p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">{actions}</div>
      </div>
    </div>
  );
}

function TripSkeleton({ label }: { label: string }) {
  return (
    <div className="container-page py-10 sm:py-14" role="status" aria-live="polite" data-testid="trip-loading">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> {label}
      </div>
      <div className="mt-6 space-y-4" aria-hidden="true">
        <div className="skeleton h-5 w-40 rounded-full" />
        <div className="skeleton h-11 w-2/3 max-w-xl rounded-lg" />
        <div className="skeleton h-4 w-full max-w-2xl" />
        <div className="grid-12 gap-y-6 pt-4">
          <div className="col-span-4 space-y-5 md:col-span-8 lg:col-span-8">
            <div className="skeleton h-72 rounded-2xl" />
            <div className="skeleton h-56 rounded-2xl" />
          </div>
          <div className="col-span-4 space-y-5 md:col-span-8 lg:col-span-4">
            <div className="skeleton h-24 rounded-2xl" />
            <div className="skeleton h-72 rounded-2xl" />
          </div>
        </div>
      </div>
    </div>
  );
}
