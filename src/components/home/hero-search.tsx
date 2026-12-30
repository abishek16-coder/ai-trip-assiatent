"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CalendarDays, MapPin } from "lucide-react";
import { isSoundEnabled, playTapSound } from "@/lib/landing-sound";

/**
 * Hero trip input: a destination and optional dates that pre-fill the plan
 * wizard via query parameters. Doesn't gate the wizard — visitors can leave
 * everything blank and still press "Plan my trip".
 */
export function HeroSearch() {
  const router = useRouter();
  const [destination, setDestination] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSoundEnabled()) void playTapSound();
    const params = new URLSearchParams();
    const cleanDestination = destination.trim();
    if (cleanDestination) params.set("destination", cleanDestination);
    if (startDate) params.set("startDate", startDate);
    if (endDate) params.set("endDate", endDate);
    const query = params.toString();
    router.push(query ? `/plan?${query}` : "/plan");
  }

  return (
    <form
      onSubmit={handleSubmit}
      role="search"
      aria-label="Start planning a trip"
      className="mt-8 rounded-2xl border border-border bg-card/95 p-2 text-foreground shadow-[0_20px_50px_-26px_rgba(0,0,0,0.35)] backdrop-blur sm:p-2.5"
    >
      <div className="flex flex-col gap-1.5 lg:flex-row lg:items-stretch">
        <label className="group flex min-w-0 flex-1 flex-col gap-0.5 rounded-xl px-3.5 py-2.5 transition-colors focus-within:bg-muted/70 focus-within:ring-3 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-card">
          <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            <MapPin className="size-3 text-primary" aria-hidden="true" /> Where to?
          </span>
          <input
            type="text"
            name="destination"
            value={destination}
            onChange={(event) => setDestination(event.target.value)}
            placeholder="Udaipur, Kerala, Ladakh…"
            autoComplete="off"
            maxLength={80}
            className="w-full min-w-0 bg-transparent font-heading text-lg font-medium text-foreground outline-none placeholder:font-sans placeholder:text-base placeholder:font-normal placeholder:text-muted-foreground"
            data-testid="hero-destination"
          />
        </label>

        <div className="hidden w-px bg-border lg:block" aria-hidden="true" />

        <label className="flex min-w-0 shrink-0 flex-col gap-0.5 rounded-xl px-3.5 py-2.5 transition-colors focus-within:bg-muted/70 focus-within:ring-3 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-card lg:w-[158px]">
          <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            <CalendarDays className="size-3 text-primary" aria-hidden="true" /> Start
          </span>
          <input
            type="date"
            name="startDate"
            value={startDate}
            onChange={(event) => {
              setStartDate(event.target.value);
              if (endDate && event.target.value && endDate < event.target.value) setEndDate(event.target.value);
            }}
            className="h-7 w-full bg-transparent text-sm text-foreground outline-none"
            aria-label="Trip start date (optional)"
          />
        </label>

        <label className="flex min-w-0 shrink-0 flex-col gap-0.5 rounded-xl px-3.5 py-2.5 transition-colors focus-within:bg-muted/70 focus-within:ring-3 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-card lg:w-[158px]">
          <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            <CalendarDays className="size-3 text-primary" aria-hidden="true" /> End
          </span>
          <input
            type="date"
            name="endDate"
            value={endDate}
            min={startDate || undefined}
            onChange={(event) => setEndDate(event.target.value)}
            className="h-7 w-full bg-transparent text-sm text-foreground outline-none"
            aria-label="Trip end date (optional)"
          />
        </label>

        <button
          type="submit"
          data-testid="hero-plan-submit"
          className="group/cta inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-accent px-6 text-base font-semibold text-accent-foreground shadow-[0_14px_30px_-16px_color-mix(in_oklab,var(--accent),black_60%)] transition-[transform,background-color,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:bg-[color-mix(in_oklch,var(--accent),white_14%)] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card active:translate-y-0 active:scale-[0.98] motion-reduce:transform-none lg:h-auto lg:self-stretch lg:px-7"
        >
          Plan my trip
          <ArrowRight
            className="size-4 transition-transform duration-200 group-hover/cta:translate-x-0.5"
            aria-hidden="true"
          />
        </button>
      </div>
    </form>
  );
}
