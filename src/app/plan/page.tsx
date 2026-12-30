"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BedDouble,
  CalendarDays,
  Check,
  IndianRupee,
  LoaderCircle,
  MapPin,
  Route,
  Sparkles,
  TriangleAlert,
  Users,
  Utensils,
  Wand2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/context/auth-context";
import { countTripDays, formatDateRange, nextWeekendIso } from "@/lib/dates";
import {
  FOOD_PREFERENCES,
  FOOD_PREFERENCE_LABELS,
  FOOD_PREFERENCE_OPTIONS,
  INTERESTS,
  INTEREST_LABELS,
  INTEREST_OPTIONS,
  STAY_PREFERENCES,
  STAY_PREFERENCE_LABELS,
  STAY_PREFERENCE_OPTIONS,
  TRANSPORT_PREFERENCES,
  TRANSPORT_PREFERENCE_LABELS,
  TRANSPORT_PREFERENCE_OPTIONS,
  TRAVEL_TYPES,
  TRAVEL_TYPE_LABELS,
  TRAVEL_TYPE_OPTIONS,
  type FoodPreference,
  type Interest,
  type StayPreference,
  type TransportPreference,
  type TravelType,
} from "@/lib/options";
import { MAX_TRAVELLERS, MAX_TRIP_DAYS, tripInputSchema } from "@/lib/schemas";
import { formatInr } from "@/lib/utils";
import { zodFieldErrors } from "@/lib/zod-errors";

const DRAFT_KEY = "rw_plan_draft_v1";

type Draft = {
  startCity: string;
  destination: string;
  startDate: string;
  endDate: string;
  travellers: string;
  totalBudget: string;
  travelType: TravelType;
  interests: Interest[];
  foodPreference: FoodPreference;
  cuisineNotes: string;
  stayPreference: StayPreference;
  transportPreference: TransportPreference;
};

function defaultDraft(): Draft {
  const weekend = nextWeekendIso();
  return {
    startCity: "",
    destination: "",
    startDate: weekend.start,
    endDate: weekend.end,
    travellers: "2",
    totalBudget: "30000",
    travelType: "leisure",
    interests: [],
    foodPreference: "any",
    cuisineNotes: "",
    stayPreference: "midrange_hotel",
    transportPreference: "mixed",
  };
}

function isOneOf<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (list as readonly string[]).includes(value);
}

/** Applies destination / date hints passed from the hero search or destination cards. */
function applyQueryOverrides(draft: Draft): Draft {
  try {
    const params = new URLSearchParams(window.location.search);
    const destination = params.get("destination")?.trim();
    const startDate = params.get("startDate");
    const endDate = params.get("endDate");
    const iso = /^\d{4}-\d{2}-\d{2}$/;
    const next = { ...draft };
    if (destination) next.destination = destination.slice(0, 120);
    if (startDate && iso.test(startDate)) {
      next.startDate = startDate;
      if (next.endDate < startDate) next.endDate = startDate;
    }
    if (endDate && iso.test(endDate) && endDate >= next.startDate) {
      next.endDate = endDate;
    }
    return next;
  } catch {
    return draft;
  }
}

function loadDraft(): Draft {
  const base = defaultDraft();
  try {
    const raw = window.sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return applyQueryOverrides(base);
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== "object") return applyQueryOverrides(base);
    const str = (key: keyof Draft, fallback: string) => (typeof parsed[key] === "string" ? (parsed[key] as string) : fallback);
    return applyQueryOverrides({
      startCity: str("startCity", base.startCity),
      destination: str("destination", base.destination),
      startDate: str("startDate", base.startDate),
      endDate: str("endDate", base.endDate),
      travellers: str("travellers", base.travellers),
      totalBudget: str("totalBudget", base.totalBudget),
      travelType: isOneOf(TRAVEL_TYPES, parsed.travelType) ? parsed.travelType : base.travelType,
      interests: Array.isArray(parsed.interests)
        ? parsed.interests.filter((item): item is Interest => isOneOf(INTERESTS, item))
        : base.interests,
      foodPreference: isOneOf(FOOD_PREFERENCES, parsed.foodPreference) ? parsed.foodPreference : base.foodPreference,
      cuisineNotes: str("cuisineNotes", base.cuisineNotes),
      stayPreference: isOneOf(STAY_PREFERENCES, parsed.stayPreference) ? parsed.stayPreference : base.stayPreference,
      transportPreference: isOneOf(TRANSPORT_PREFERENCES, parsed.transportPreference)
        ? parsed.transportPreference
        : base.transportPreference,
    });
  } catch {
    return applyQueryOverrides(base);
  }
}

function toNumber(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : undefined;
}

function draftToInput(draft: Draft): unknown {
  return {
    startCity: draft.startCity,
    destination: draft.destination,
    startDate: draft.startDate,
    endDate: draft.endDate,
    travellers: toNumber(draft.travellers),
    totalBudget: toNumber(draft.totalBudget),
    travelType: draft.travelType,
    interests: draft.interests,
    foodPreference: draft.foodPreference,
    cuisineNotes: draft.cuisineNotes,
    stayPreference: draft.stayPreference,
    transportPreference: draft.transportPreference,
  };
}

/* -------------------------------------------------------------------------- */
/*                                   Steps                                    */
/* -------------------------------------------------------------------------- */

const STEPS = [
  { id: "basics", label: "Trip basics", hint: "Where, when and how many" },
  { id: "style", label: "Travel style", hint: "What you enjoy" },
  { id: "comfort", label: "Food, stay & transport", hint: "How you like to travel" },
  { id: "review", label: "Review & generate", hint: "Check and bring it to life" },
] as const;

const STEP_FIELDS: Record<number, string[]> = {
  0: ["startCity", "destination", "startDate", "endDate", "travellers", "totalBudget"],
  1: ["travelType", "interests"],
  2: ["foodPreference", "cuisineNotes", "stayPreference", "transportPreference"],
  3: [],
};

function validateStep(step: number, draft: Draft): Record<string, string> {
  const parsed = tripInputSchema.safeParse(draftToInput(draft));
  if (parsed.success) return {};
  const all = zodFieldErrors(parsed.error, true);
  const allowed = STEP_FIELDS[step];
  const filtered: Record<string, string> = {};
  for (const [key, message] of Object.entries(all)) {
    if (allowed.length === 0 || allowed.includes(key)) filtered[key] = message;
  }
  return filtered;
}

const GENERATING_MESSAGES = [
  "Reading your travel style and preferences…",
  "Sketching each day around your interests…",
  "Estimating costs and checking them against your budget…",
  "Looking up places on the map (about one per second)…",
  "Almost there — saving your itinerary…",
];

/* -------------------------------------------------------------------------- */
/*                                   Page                                     */
/* -------------------------------------------------------------------------- */

export default function PlanPage() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="container-page max-w-4xl py-12 sm:py-16" aria-busy="true" aria-label="Loading trip planner">
        <div className="skeleton h-4 w-36" />
        <div className="skeleton mt-4 h-11 w-80 max-w-full" />
        <div className="skeleton mt-3 h-4 w-full max-w-lg" />
        <div className="skeleton mt-8 h-14 w-full rounded-xl" />
        <div className="skeleton mt-6 h-96 w-full rounded-2xl" />
      </div>
    );
  }

  if (!user) return <SignInGate />;

  return <PlanWizard />;
}

function SignInGate() {
  return (
    <div className="relative flex flex-1 flex-col items-center justify-center px-4 py-16 text-center sm:py-24">
      <div className="atlas-grid pointer-events-none absolute inset-0 -z-10 opacity-50" aria-hidden="true" />
      <div className="max-w-lg rounded-2xl border border-border bg-card/85 px-6 py-10 shadow-[0_28px_60px_-40px_color-mix(in_oklab,var(--foreground),transparent)] backdrop-blur-sm sm:px-10">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full border border-border bg-background text-primary">
          <MapPin className="size-5" aria-hidden="true" />
        </span>
        <h1 className="type-h3 mt-6">Sign in to start planning</h1>
        <p className="measure mx-auto mt-3 text-[15px] leading-relaxed text-muted-foreground">
          Your itinerary is saved to your account so you can come back to it, edit it, share a read-only link and send
          a booking request.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild size="lg" className="h-12 px-6">
            <Link href="/login?next=/plan">
              Sign in to continue <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild variant="outline" size="lg" className="h-12 px-6">
            <Link href="/">Back to home</Link>
          </Button>
        </div>
        <p className="mt-6 text-xs leading-relaxed text-muted-foreground" data-testid="plan-gate-note">
          No accounts database configured yet? Demo mode lets you sign in with any email to try the full flow.
        </p>
      </div>
    </div>
  );
}

function PlanWizard() {
  const router = useRouter();
  const { authedFetch, status } = useAuth();
  const [draft, setDraft] = useState<Draft>(() => loadDraft());
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [progressIndex, setProgressIndex] = useState(0);
  const topRef = useRef<HTMLDivElement | null>(null);

  // Persist the draft so a detour to the sign-in page does not lose the form.
  useEffect(() => {
    if (submitting) return;
    try {
      window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // Storage can be blocked (private mode); the form still works in memory.
    }
  }, [draft, submitting]);

  useEffect(() => {
    if (!submitting) return;
    const timer = window.setInterval(() => {
      setProgressIndex((index) => Math.min(index + 1, GENERATING_MESSAGES.length - 1));
    }, 3200);
    return () => window.clearInterval(timer);
  }, [submitting]);

  function update<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((current) => {
      const next = { ...current, [key]: value };
      if (key === "startDate" && typeof value === "string" && value && next.endDate < value) {
        next.endDate = value;
      }
      return next;
    });
    setErrors((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key as string];
      return next;
    });
  }

  function toggleInterest(interest: Interest) {
    setDraft((current) => {
      const exists = current.interests.includes(interest);
      return {
        ...current,
        interests: exists ? current.interests.filter((item) => item !== interest) : [...current.interests, interest],
      };
    });
    setErrors((current) => {
      if (!("interests" in current)) return current;
      const next = { ...current };
      delete next.interests;
      return next;
    });
  }

  const days = countTripDays(draft.startDate, draft.endDate);
  const budgetNumber = toNumber(draft.totalBudget) ?? 0;
  const travellersNumber = toNumber(draft.travellers) ?? 0;
  const perPersonPreview =
    budgetNumber > 0 && travellersNumber > 0 ? Math.round(budgetNumber / travellersNumber) : null;

  const reviewSummary = useMemo(() => {
    const dateRange =
      draft.startDate && draft.endDate ? formatDateRange(draft.startDate, draft.endDate) : "Dates not set";
    return {
      dateRange,
      days,
      nights: Math.max(0, days - 1),
      interestsLabel:
        draft.interests.length > 0 ? draft.interests.map((interest) => INTEREST_LABELS[interest]).join(", ") : "None yet",
    };
  }, [draft.startDate, draft.endDate, draft.interests, days]);

  function goToStep(next: number) {
    if (next < 0 || next > STEPS.length - 1) return;
    // Moving forward only through the Continue button; jumping backward or
    // editing from review is always allowed.
    setErrors({});
    setSubmitError(null);
    setStep(next);
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function handleContinue() {
    const stepErrors = validateStep(step, draft);
    if (Object.keys(stepErrors).length > 0) {
      setErrors(stepErrors);
      return;
    }
    goToStep(step + 1);
  }

  async function handleGenerate() {
    if (submitting) return;
    const allErrors = validateStep(3, draft);
    if (Object.keys(allErrors).length > 0) {
      setErrors(allErrors);
      setSubmitError("Please fix the highlighted details before generating your trip.");
      return;
    }

    const parsed = tripInputSchema.safeParse(draftToInput(draft));
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error, true));
      return;
    }

    setErrors({});
    setSubmitError(null);
    setProgressIndex(0);
    setSubmitting(true);

    try {
      const response = await authedFetch("/api/generate-trip", {
        method: "POST",
        body: JSON.stringify(parsed.data),
      });

      if (response.status === 401) {
        router.push("/login?next=/plan");
        return;
      }

      const payload = (await response.json().catch(() => null)) as
        | { trip?: { id?: string }; error?: string; fieldErrors?: Record<string, string> }
        | null;

      if (!response.ok || !payload?.trip?.id) {
        if (payload?.fieldErrors) setErrors(payload.fieldErrors);
        setSubmitError(payload?.error ?? "We could not generate your trip right now. Please try again.");
        setSubmitting(false);
        return;
      }

      try {
        window.sessionStorage.removeItem(DRAFT_KEY);
      } catch {
        // Ignore storage failures.
      }
      router.push(`/trips/${payload.trip.id}`);
    } catch (error) {
      console.error("[plan] generate request failed", error);
      setSubmitError("Network error — check your connection and try again.");
      setSubmitting(false);
    }
  }

  const errorList = Object.entries(errors);

  return (
    <div className="relative flex-1">
      <div className="atlas-grid pointer-events-none absolute inset-x-0 top-0 -z-10 h-[420px] opacity-50" aria-hidden="true" />
      <div ref={topRef} className="container-page max-w-4xl scroll-mt-24 py-10 sm:py-14">
        <div className="flex flex-col gap-3">
          <span className="eyebrow flex items-center gap-3 text-muted-foreground">
            <span className="h-px w-8 bg-accent" aria-hidden="true" />
            <Route className="size-3.5" aria-hidden="true" /> Trip planner
          </span>
          <h1 className="type-h2">Plan your next trip</h1>
          <p className="measure text-[15px] leading-relaxed text-muted-foreground sm:text-base">
            Answer a few quick questions. We turn them into a day-by-day itinerary with an estimated budget for the
            whole group and a map of the stops.
          </p>
        </div>

        {/* Stepper */}
        <ol className="mt-10 grid grid-cols-4 gap-2 sm:gap-4" aria-label="Planning steps">
          {STEPS.map((item, index) => {
            const state = index < step ? "done" : index === step ? "current" : "upcoming";
            const clickable = index < step && !submitting;
            return (
              <li key={item.id} className="flex flex-col gap-2">
                <div
                  className={`h-1 rounded-full transition-colors duration-300 ${
                    state === "upcoming" ? "bg-border" : state === "current" ? "bg-accent" : "bg-primary"
                  }`}
                  aria-hidden="true"
                />
                <button
                  type="button"
                  disabled={!clickable}
                  onClick={() => clickable && goToStep(index)}
                  aria-current={state === "current" ? "step" : undefined}
                  aria-label={`Step ${index + 1}: ${item.label}${state === "done" ? " (completed)" : ""}`}
                  className={`flex items-center gap-2 rounded-md text-left text-xs font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring sm:text-sm ${
                    state === "current"
                      ? "text-foreground"
                      : state === "done"
                        ? "text-foreground hover:text-primary"
                        : "text-muted-foreground"
                  } ${clickable ? "cursor-pointer" : "cursor-default"}`}
                >
                  <span
                    className={`flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold transition-colors ${
                      state === "done"
                        ? "bg-primary text-primary-foreground"
                        : state === "current"
                          ? "bg-accent text-accent-foreground"
                          : "border border-border bg-background text-muted-foreground"
                    }`}
                  >
                    {state === "done" ? <Check className="size-3.5" aria-hidden="true" /> : index + 1}
                  </span>
                  <span className="truncate max-sm:sr-only">{item.label}</span>
                </button>
              </li>
            );
          })}
        </ol>

        <Card className="mt-8 gap-0 rounded-2xl border border-border bg-card py-0 shadow-[0_30px_70px_-50px_color-mix(in_oklab,var(--foreground),transparent)]">
          <CardHeader className="border-b border-border px-5 py-5 sm:px-8 sm:py-6">
            <p className="eyebrow text-muted-foreground">
              Step {step + 1} of {STEPS.length}
            </p>
            <CardTitle className="type-h4 mt-1">{STEPS[step].label}</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">{STEPS[step].hint}</p>
          </CardHeader>

          <CardContent className="px-5 py-6 sm:px-8 sm:py-8">
            {submitting ? (
              <GeneratingPanel
                destination={draft.destination.trim() || "your destination"}
                message={GENERATING_MESSAGES[progressIndex] ?? GENERATING_MESSAGES[0]}
                index={progressIndex}
              />
            ) : (
              <div key={step} className="animate-rise">
                {step === 0 ? (
                  <div className="grid gap-6 sm:grid-cols-2">
                    <Field
                      id="start-city"
                      label="Starting city"
                      icon={<MapPin className="size-3.5" aria-hidden="true" />}
                      error={errors.startCity}
                      hint="Where you set off from. Travel to the destination is not included in the budget."
                      className="sm:col-span-1"
                    >
                      <Input
                        id="start-city"
                        name="startCity"
                        placeholder="e.g. Mumbai"
                        autoComplete="off"
                        value={draft.startCity}
                        onChange={(event) => update("startCity", event.target.value)}
                        aria-invalid={Boolean(errors.startCity)}
                        className="h-10 text-sm"
                        data-testid="start-city"
                      />
                    </Field>

                    <Field
                      id="destination"
                      label="Destination"
                      icon={<Sparkles className="size-3.5" aria-hidden="true" />}
                      error={errors.destination}
                      hint="A city, region or country — one destination per trip."
                    >
                      <Input
                        id="destination"
                        name="destination"
                        placeholder="e.g. Jaipur, Rajasthan"
                        autoComplete="off"
                        value={draft.destination}
                        onChange={(event) => update("destination", event.target.value)}
                        aria-invalid={Boolean(errors.destination)}
                        className="h-10 text-sm"
                        data-testid="destination"
                      />
                    </Field>

                    <Field
                      id="start-date"
                      label="Start date"
                      icon={<CalendarDays className="size-3.5" aria-hidden="true" />}
                      error={errors.startDate}
                    >
                      <Input
                        id="start-date"
                        name="startDate"
                        type="date"
                        value={draft.startDate}
                        onChange={(event) => update("startDate", event.target.value)}
                        aria-invalid={Boolean(errors.startDate)}
                        className="h-10 text-sm"
                        data-testid="start-date"
                      />
                    </Field>

                    <Field
                      id="end-date"
                      label="End date"
                      icon={<CalendarDays className="size-3.5" aria-hidden="true" />}
                      error={errors.endDate}
                      hint={
                        days > 0
                          ? `${days} day${days === 1 ? "" : "s"} · ${Math.max(0, days - 1)} night${Math.max(0, days - 1) === 1 ? "" : "s"} (max ${MAX_TRIP_DAYS} days)`
                          : `Up to ${MAX_TRIP_DAYS} days per trip`
                      }
                    >
                      <Input
                        id="end-date"
                        name="endDate"
                        type="date"
                        value={draft.endDate}
                        onChange={(event) => update("endDate", event.target.value)}
                        aria-invalid={Boolean(errors.endDate)}
                        className="h-10 text-sm"
                        data-testid="end-date"
                      />
                    </Field>

                    <Field
                      id="travellers"
                      label="Travellers"
                      icon={<Users className="size-3.5" aria-hidden="true" />}
                      error={errors.travellers}
                      hint={`Including you, up to ${MAX_TRAVELLERS} travellers.`}
                    >
                      <Input
                        id="travellers"
                        name="travellers"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={MAX_TRAVELLERS}
                        step={1}
                        value={draft.travellers}
                        onChange={(event) => update("travellers", event.target.value)}
                        aria-invalid={Boolean(errors.travellers)}
                        className="h-10 text-sm"
                        data-testid="travellers"
                      />
                    </Field>

                    <Field
                      id="total-budget"
                      label="Total budget (INR)"
                      icon={<IndianRupee className="size-3.5" aria-hidden="true" />}
                      error={errors.totalBudget}
                      hint={
                        perPersonPreview !== null
                          ? `≈ ${formatInr(perPersonPreview)} per person. For the whole group; excludes travel from ${draft.startCity.trim() || "your start city"}.`
                          : "Total for everyone, in Indian Rupees. Excludes travel to the destination."
                      }
                    >
                      <Input
                        id="total-budget"
                        name="totalBudget"
                        type="number"
                        inputMode="numeric"
                        min={1000}
                        step={500}
                        value={draft.totalBudget}
                        onChange={(event) => update("totalBudget", event.target.value)}
                        aria-invalid={Boolean(errors.totalBudget)}
                        className="h-10 text-sm"
                        data-testid="total-budget"
                      />
                    </Field>
                  </div>
                ) : null}

                {step === 1 ? (
                  <div className="flex flex-col gap-7">
                    <div>
                      <p className="text-sm font-medium">What kind of trip is this?</p>
                      {errors.travelType ? (
                        <p role="alert" className="mt-1 text-xs text-destructive">
                          {errors.travelType}
                        </p>
                      ) : null}
                      <div className="mt-3 grid gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="Travel type">
                        {TRAVEL_TYPE_OPTIONS.map((option) => {
                          const selected = draft.travelType === option.value;
                          return (
                            <button
                              key={option.value}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              onClick={() => update("travelType", option.value)}
                              data-testid={`travel-type-${option.value}`}
                              className={`flex items-start gap-3 rounded-xl border px-4 py-3.5 text-left transition-[border-color,background-color,box-shadow,transform] duration-200 outline-none focus-visible:ring-3 focus-visible:ring-ring active:scale-[0.99] ${
                                selected
                                  ? "border-accent bg-amber-soft/70 shadow-[0_0_0_1px_var(--accent)]"
                                  : "border-border bg-background/50 hover:border-foreground/25 hover:bg-muted/50"
                              }`}
                            >
                              <span
                                className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors ${
                                  selected ? "border-accent-foreground/70 bg-accent" : "border-input bg-card"
                                }`}
                                aria-hidden="true"
                              >
                                {selected ? <span className="size-1.5 rounded-full bg-accent-foreground" /> : null}
                              </span>
                              <span>
                                <span className="block text-sm font-medium text-foreground">{option.label}</span>
                                <span className="mt-0.5 block text-xs text-muted-foreground">{option.description}</span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <p className="text-sm font-medium">What are you into?</p>
                        <p className="text-xs text-muted-foreground">
                          Pick at least one · {draft.interests.length} selected
                        </p>
                      </div>
                      {errors.interests ? (
                        <p role="alert" className="mt-1 text-xs text-destructive">
                          {errors.interests}
                        </p>
                      ) : null}
                      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Interests">
                        {INTEREST_OPTIONS.map((option) => {
                          const selected = draft.interests.includes(option.value);
                          return (
                            <button
                              key={option.value}
                              type="button"
                              role="checkbox"
                              aria-checked={selected}
                              onClick={() => toggleInterest(option.value)}
                              data-testid={`interest-${option.value}`}
                              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm transition-[border-color,background-color,color,transform] duration-200 outline-none focus-visible:ring-3 focus-visible:ring-ring active:scale-[0.97] ${
                                selected
                                  ? "border-accent bg-accent font-medium text-accent-foreground"
                                  : "border-border bg-background/50 text-foreground hover:border-foreground/25 hover:bg-muted/50"
                              }`}
                            >
                              {selected ? <Check className="size-3.5" aria-hidden="true" /> : null}
                              {option.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ) : null}

                {step === 2 ? (
                  <div className="grid gap-6 sm:grid-cols-2">
                    <Field
                      id="food-preference"
                      label="Food preference"
                      icon={<Utensils className="size-3.5" aria-hidden="true" />}
                      error={errors.foodPreference}
                      hint="Every meal suggestion in your plan follows this."
                    >
                      <NativeSelect
                        id="food-preference"
                        value={draft.foodPreference}
                        onChange={(value) => update("foodPreference", value as FoodPreference)}
                        invalid={Boolean(errors.foodPreference)}
                        data-testid="food-preference"
                      >
                        {FOOD_PREFERENCE_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </NativeSelect>
                    </Field>

                    <Field
                      id="stay-preference"
                      label="Where you'd like to stay"
                      icon={<BedDouble className="size-3.5" aria-hidden="true" />}
                      error={errors.stayPreference}
                      hint="Used for the stay estimate. We never invent specific hotels."
                    >
                      <NativeSelect
                        id="stay-preference"
                        value={draft.stayPreference}
                        onChange={(value) => update("stayPreference", value as StayPreference)}
                        invalid={Boolean(errors.stayPreference)}
                        data-testid="stay-preference"
                      >
                        {STAY_PREFERENCE_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </NativeSelect>
                    </Field>

                    <Field
                      id="transport-preference"
                      label="Getting around locally"
                      icon={<Route className="size-3.5" aria-hidden="true" />}
                      error={errors.transportPreference}
                      hint="Each activity includes how to reach it using this."
                      className="sm:col-span-2"
                    >
                      <NativeSelect
                        id="transport-preference"
                        value={draft.transportPreference}
                        onChange={(value) => update("transportPreference", value as TransportPreference)}
                        invalid={Boolean(errors.transportPreference)}
                        data-testid="transport-preference"
                      >
                        {TRANSPORT_PREFERENCE_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </NativeSelect>
                    </Field>

                    <Field
                      id="cuisine-notes"
                      label="Food notes (optional)"
                      icon={<Utensils className="size-3.5" aria-hidden="true" />}
                      error={errors.cuisineNotes}
                      hint="Allergies, must-try dishes, budget-friendly picks…"
                      className="sm:col-span-2"
                    >
                      <Textarea
                        id="cuisine-notes"
                        name="cuisineNotes"
                        rows={3}
                        maxLength={200}
                        placeholder="e.g. Nut allergy; would love to try local thali and street chaat"
                        value={draft.cuisineNotes}
                        onChange={(event) => update("cuisineNotes", event.target.value)}
                        aria-invalid={Boolean(errors.cuisineNotes)}
                        className="min-h-20 text-sm"
                        data-testid="cuisine-notes"
                      />
                    </Field>
                  </div>
                ) : null}

                {step === 3 ? (
                  <div className="flex flex-col gap-5">
                    <div className="rounded-xl border border-border bg-muted/40 p-5 sm:p-6" data-testid="review-summary">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="eyebrow text-muted-foreground">Your trip</p>
                          <h3 className="type-h4 mt-1.5">
                            {draft.destination.trim() || "Destination"}
                          </h3>
                          <p className="mt-1 text-sm text-muted-foreground">
                            From {draft.startCity.trim() || "start city"} · {reviewSummary.dateRange} ·{" "}
                            {reviewSummary.days} day{reviewSummary.days === 1 ? "" : "s"}
                            {reviewSummary.nights > 0
                              ? ` (${reviewSummary.nights} night${reviewSummary.nights === 1 ? "" : "s"})`
                              : " (day trip)"}
                          </p>
                        </div>
                        <Button type="button" variant="outline" size="sm" onClick={() => goToStep(0)}>
                          Edit basics
                        </Button>
                      </div>

                      <dl className="mt-5 grid gap-x-6 gap-y-3.5 text-sm sm:grid-cols-2">
                        <ReviewRow
                          icon={<Users className="size-3.5" aria-hidden="true" />}
                          label="Travellers"
                          value={`${draft.travellers || "—"} ${Number(draft.travellers) === 1 ? "traveller" : "travellers"}`}
                        />
                        <ReviewRow
                          icon={<IndianRupee className="size-3.5" aria-hidden="true" />}
                          label="Total budget"
                          value={
                            budgetNumber > 0
                              ? `${formatInr(budgetNumber)}${perPersonPreview !== null ? ` (≈ ${formatInr(perPersonPreview)} each)` : ""}`
                              : "—"
                          }
                        />
                        <ReviewRow
                          icon={<Sparkles className="size-3.5" aria-hidden="true" />}
                          label="Travel style"
                          value={TRAVEL_TYPE_LABELS[draft.travelType]}
                          action={
                            <button type="button" onClick={() => goToStep(1)} className="text-xs font-medium text-primary underline-offset-4 hover:underline">
                              Edit
                            </button>
                          }
                        />
                        <ReviewRow
                          icon={<Check className="size-3.5" aria-hidden="true" />}
                          label="Interests"
                          value={reviewSummary.interestsLabel}
                          action={
                            <button type="button" onClick={() => goToStep(1)} className="text-xs font-medium text-primary underline-offset-4 hover:underline">
                              Edit
                            </button>
                          }
                        />
                        <ReviewRow
                          icon={<Utensils className="size-3.5" aria-hidden="true" />}
                          label="Food"
                          value={`${FOOD_PREFERENCE_LABELS[draft.foodPreference]}${draft.cuisineNotes.trim() ? ` · ${draft.cuisineNotes.trim()}` : ""}`}
                          action={
                            <button type="button" onClick={() => goToStep(2)} className="text-xs font-medium text-primary underline-offset-4 hover:underline">
                              Edit
                            </button>
                          }
                        />
                        <ReviewRow
                          icon={<BedDouble className="size-3.5" aria-hidden="true" />}
                          label="Stay"
                          value={STAY_PREFERENCE_LABELS[draft.stayPreference]}
                        />
                        <ReviewRow
                          icon={<Route className="size-3.5" aria-hidden="true" />}
                          label="Local transport"
                          value={TRANSPORT_PREFERENCE_LABELS[draft.transportPreference]}
                        />
                      </dl>
                    </div>

                    {status.mockAI ? (
                      <div className="flex items-start gap-2.5 rounded-xl border border-dashed border-accent/70 bg-amber-soft/60 px-4 py-3 text-xs leading-relaxed">
                        <Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
                        <p>
                          <span className="font-semibold">Sample itinerary mode.</span> AI generation is not configured
                          or unavailable, so this will create a clearly-labelled sample plan from these inputs. Budget
                          totals are still calculated for real.
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        Your itinerary is generated by {status.aiModel ?? "AI"} from these details, then checked for
                        structure and costs. Prices and timings are estimates, not bookings.
                      </p>
                    )}

                    {errorList.length > 0 || submitError ? (
                      <div
                        role="alert"
                        className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
                        data-testid="plan-error"
                      >
                        {submitError ? <p className="font-medium">{submitError}</p> : null}
                        {errorList.length > 0 ? (
                          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs">
                            {errorList.map(([key, message]) => (
                              <li key={key}>{message}</li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            )}
          </CardContent>

          {!submitting ? (
            <div className="flex flex-col-reverse gap-2 border-t border-border bg-muted/30 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-8 sm:py-5">
              {step > 0 ? (
                <Button type="button" variant="ghost" onClick={() => goToStep(step - 1)} data-testid="prev-step">
                  <ArrowLeft aria-hidden="true" /> Back
                </Button>
              ) : (
                <span className="hidden sm:block" />
              )}

              {step < STEPS.length - 1 ? (
                <Button type="button" size="lg" className="h-11 px-6" onClick={handleContinue} data-testid="next-step">
                  Continue <ArrowRight aria-hidden="true" />
                </Button>
              ) : (
                <Button
                  type="button"
                  size="lg"
                  className="h-11 px-6"
                  onClick={() => void handleGenerate()}
                  data-testid="generate-trip"
                >
                  <Wand2 aria-hidden="true" /> Generate my trip
                </Button>
              )}
            </div>
          ) : null}
        </Card>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                              Small subcomponents                           */
/* -------------------------------------------------------------------------- */

function Field({
  id,
  label,
  icon,
  error,
  hint,
  className,
  children,
}: {
  id: string;
  label: string;
  icon?: React.ReactNode;
  error?: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`flex flex-col gap-2 ${className ?? ""}`}>
      <Label htmlFor={id} className="gap-1.5 text-[13px] font-medium text-foreground">
        <span className="text-primary">{icon}</span>
        {label}
      </Label>
      {children}
      {error ? (
        <p role="alert" className="flex items-start gap-1.5 text-xs leading-relaxed text-destructive">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" /> {error}
        </p>
      ) : hint ? (
        <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

function NativeSelect({
  id,
  value,
  onChange,
  invalid,
  children,
  ...props
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  children: React.ReactNode;
  "data-testid"?: string;
}) {
  return (
    <div className="relative">
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={invalid || undefined}
        className="h-10 w-full appearance-none rounded-lg border border-input bg-card/70 px-3 pr-9 text-sm text-foreground outline-none transition-[border-color,box-shadow,background-color] duration-200 hover:border-foreground/25 focus-visible:border-ring focus-visible:bg-card focus-visible:ring-3 focus-visible:ring-ring aria-invalid:border-destructive aria-invalid:ring-4 aria-invalid:ring-destructive/15 dark:bg-input/30"
        {...props}
      >
        {children}
      </select>
      <svg
        viewBox="0 0 20 20"
        className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        aria-hidden="true"
      >
        <path d="M6 8l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

function ReviewRow({
  icon,
  label,
  value,
  action,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 text-muted-foreground">{icon}</span>
      <div className="min-w-0 flex-1">
        <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
        <dd className="mt-0.5 break-words font-medium text-foreground">{value}</dd>
      </div>
      {action ? <div className="shrink-0 pt-0.5">{action}</div> : null}
    </div>
  );
}

function GeneratingPanel({ destination, message, index }: { destination: string; message: string; index: number }) {
  const progress = Math.min(100, ((index + 1) / GENERATING_MESSAGES.length) * 100);
  return (
    <div className="flex flex-col items-center py-4 text-center sm:py-6" role="status" aria-live="polite" data-testid="generating-panel">
      <div className="relative flex size-16 items-center justify-center">
        <span className="absolute inset-0 rounded-full border border-accent/40" aria-hidden="true" />
        <span className="absolute inset-0 rounded-full border-2 border-transparent border-t-accent animate-spin [animation-duration:1.6s]" aria-hidden="true" />
        <span className="flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Sparkles className="size-5" aria-hidden="true" />
        </span>
      </div>
      <h2 className="type-h4 mt-5">Planning your trip to {destination}</h2>
      <p className="measure mt-2 text-sm leading-relaxed text-muted-foreground">
        This usually takes 10–30 seconds. Longer trips can take up to a minute while we look up places for the map.
        Please keep this tab open.
      </p>

      <div className="mt-7 w-full max-w-sm">
        <div
          className="h-1.5 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress)}
          aria-label="Itinerary generation progress"
        >
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-700 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
        <p className="mt-3 text-sm font-medium text-foreground" aria-live="polite">
          {message}
        </p>
      </div>

      <ol className="mt-5 flex w-full max-w-sm flex-col gap-2 text-left text-xs">
        {GENERATING_MESSAGES.map((item, itemIndex) => (
          <li
            key={item}
            className={`flex items-center gap-2.5 transition-colors ${
              itemIndex < index
                ? "text-foreground"
                : itemIndex === index
                  ? "font-medium text-foreground"
                  : "text-muted-foreground/70"
            }`}
          >
            {itemIndex < index ? (
              <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <Check className="size-2.5" aria-hidden="true" />
              </span>
            ) : (
              <span
                className={`flex size-4 shrink-0 items-center justify-center rounded-full border ${
                  itemIndex === index ? "border-accent bg-accent/20" : "border-border"
                }`}
                aria-hidden="true"
              >
                {itemIndex === index ? <LoaderCircle className="size-2.5 animate-spin" /> : null}
              </span>
            )}
            {item}
          </li>
        ))}
      </ol>

      {/* Skeleton preview of the itinerary being written */}
      <div className="mt-8 grid w-full gap-3 sm:grid-cols-2" aria-hidden="true">
        {[0, 1].map((card) => (
          <div key={card} className="rounded-xl border border-border bg-background/60 p-4 text-left">
            <div className="flex items-center gap-3">
              <div className="skeleton size-9 rounded-lg" />
              <div className="flex-1 space-y-2">
                <div className="skeleton h-3 w-2/3" />
                <div className="skeleton h-2.5 w-1/3" />
              </div>
            </div>
            <div className="mt-4 space-y-2.5">
              <div className="skeleton h-2.5 w-full" />
              <div className="skeleton h-2.5 w-11/12" />
              <div className="skeleton h-2.5 w-4/5" />
              <div className="skeleton h-2.5 w-2/3" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
