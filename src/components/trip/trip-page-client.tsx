"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Compass, LoaderCircle, MapPin, RefreshCw, TriangleAlert } from "lucide-react";
import { TripView } from "@/components/trip/trip-view";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/auth-context";
import { tripSchema, type Trip } from "@/lib/schemas";

type FetchResult =
  | { key: string; reload: number; status: "ready"; trip: Trip }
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

        const payload = (await response.json().catch(() => null)) as { trip?: unknown; error?: string } | null;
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
        setResult({ key, reload, status: "ready", trip: parsed.data });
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

  return <TripView key={current.trip.id} initialTrip={current.trip} />;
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
    <div className="mx-auto flex w-full max-w-lg flex-col items-center px-4 py-16 text-center sm:py-24" data-testid={testId}>
      <span className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">{icon}</span>
      <h1 className="mt-5 text-3xl font-semibold">{title}</h1>
      <p className="mt-3 max-w-md text-muted-foreground">{message}</p>
      <div className="mt-7 flex flex-col gap-3 sm:flex-row">{actions}</div>
    </div>
  );
}

function TripSkeleton({ label }: { label: string }) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6" role="status" aria-live="polite" data-testid="trip-loading">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> {label}
      </div>
      <div className="mt-6 space-y-4" aria-hidden="true">
        <div className="h-6 w-48 animate-pulse rounded-md bg-muted" />
        <div className="h-10 w-2/3 max-w-xl animate-pulse rounded-lg bg-muted" />
        <div className="h-4 w-full max-w-2xl animate-pulse rounded-md bg-muted" />
        <div className="grid gap-6 pt-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-4">
            <div className="h-64 animate-pulse rounded-2xl bg-muted" />
            <div className="h-64 animate-pulse rounded-2xl bg-muted" />
          </div>
          <div className="h-80 animate-pulse rounded-2xl bg-muted" />
        </div>
      </div>
    </div>
  );
}
