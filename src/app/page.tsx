import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  Check,
  CircleDollarSign,
  Compass,
  Link2,
  MapPinned,
  RefreshCw,
  Route,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Wallet,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const PREVIEW_DAYS = [
  { day: 1, title: "Old town & first tastes", stops: ["Heritage walking loop", "Local thali lunch", "Rooftop sunset point"], cost: "₹2,400" },
  { day: 2, title: "Lakes, lanes & markets", stops: ["Palace museum", "Boat ride", "Evening bazaar"], cost: "₹3,100" },
  { day: 3, title: "A slower day out", stops: ["Craft workshop", "Cafe break", "Gardens at dusk"], cost: "₹1,850" },
  { day: 4, title: "Last bites & goodbye", stops: ["Breakfast street crawl", "Souvenir shopping"], cost: "₹1,300" },
];

const STEPS = [
  {
    icon: SlidersHorizontal,
    title: "Tell us how you travel",
    body: "Dates, destination, who is coming, your total budget in rupees, and what you actually enjoy — food, pace, stays and transport.",
  },
  {
    icon: Sparkles,
    title: "Get a day-by-day plan",
    body: "Activities with times, durations, estimated costs, how to get around and a tip for each stop, plus a budget breakdown and a map.",
  },
  {
    icon: Send,
    title: "Save, share, request",
    body: "Keep it in your trips, send a read-only share link, regenerate any day you are not happy with, and send a booking request.",
  },
];

const BUDGET_ROWS = [
  { label: "Stay", value: "₹12,600", width: "36%", color: "bg-chart-1" },
  { label: "Food & drinks", value: "₹8,400", width: "24%", color: "bg-chart-2" },
  { label: "Activities", value: "₹7,000", width: "20%", color: "bg-chart-3" },
  { label: "Local transport", value: "₹4,200", width: "12%", color: "bg-chart-4" },
  { label: "Buffer", value: "₹2,800", width: "8%", color: "bg-chart-5" },
];

export default function HomePage() {
  return (
    <>
      {/* ------------------------------- Hero ------------------------------- */}
      <section className="hero-canvas relative overflow-hidden">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-12 px-4 pb-16 pt-12 sm:px-6 sm:pb-24 sm:pt-20 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10">
          <div className="animate-rise space-y-7">
            <Badge variant="outline" className="h-auto gap-1.5 border-primary/25 bg-background/70 px-3 py-1.5 text-xs font-medium text-foreground backdrop-blur">
              <Sparkles className="size-3.5 text-chart-2" aria-hidden="true" />
              AI itineraries built around your budget in ₹
            </Badge>

            <h1 className="font-heading text-[2.65rem] leading-[1.02] font-semibold tracking-tight text-balance sm:text-6xl lg:text-[4.25rem]">
              Your next trip,
              <br />
              <em className="font-light text-primary">planned</em> day by day.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              Roamwise turns your dates, travel style and total budget into a complete itinerary — with a map,
              an honest budget breakdown and the option to send a booking request when you are ready.
            </p>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <Button asChild size="lg" className="h-12 rounded-xl px-6 text-base shadow-lg shadow-primary/15">
                <Link href="/plan">
                  Plan my trip <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-12 rounded-xl bg-background/60 px-6 text-base backdrop-blur">
                <Link href="#how-it-works">See how it works</Link>
              </Button>
            </div>

            <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
              <li className="flex items-center gap-1.5">
                <Check className="size-4 text-primary" aria-hidden="true" /> No payments, ever
              </li>
              <li className="flex items-center gap-1.5">
                <Check className="size-4 text-primary" aria-hidden="true" /> Budget checked in code
              </li>
              <li className="flex items-center gap-1.5">
                <Check className="size-4 text-primary" aria-hidden="true" /> Booking requests, not bookings
              </li>
            </ul>
          </div>

          {/* Postcard-style itinerary preview */}
          <div className="animate-rise-delay-1 relative mx-auto w-full max-w-md lg:mx-0 lg:justify-self-end" aria-label="Sample itinerary preview">
            <div className="dotted-grid absolute -inset-6 -z-10 rounded-[2rem] opacity-60" aria-hidden="true" />

            <div className="absolute -right-3 -top-5 hidden w-56 rotate-6 rounded-2xl border border-border bg-card p-4 paper-shadow sm:block" aria-hidden="true">
              <div className="map-grid relative h-28 overflow-hidden rounded-xl border border-border/70">
                <svg viewBox="0 0 220 112" className="absolute inset-0 h-full w-full" role="presentation">
                  <path d="M22 84 C 58 22, 104 100, 138 46 S 186 34, 200 22" fill="none" stroke="var(--color-chart-2)" strokeWidth="2.5" className="route-dash" strokeLinecap="round" />
                  <circle cx="22" cy="84" r="7" fill="var(--color-chart-1)" stroke="#fff" strokeWidth="2" />
                  <circle cx="138" cy="46" r="7" fill="var(--color-chart-2)" stroke="#fff" strokeWidth="2" />
                  <circle cx="200" cy="22" r="7" fill="var(--color-chart-3)" stroke="#fff" strokeWidth="2" />
                </svg>
                <span className="absolute bottom-2 left-2 rounded bg-background/80 px-1.5 py-0.5 text-[9px] text-muted-foreground">Illustrative map</span>
              </div>
              <p className="mt-3 font-heading text-sm font-semibold">Saved &amp; shareable</p>
              <p className="text-[11px] text-muted-foreground">Revocable read-only link</p>
            </div>

            <div className="relative rotate-[-1.5deg] rounded-[1.6rem] border border-border bg-card p-5 paper-shadow sm:p-6">
              <span className="tape absolute -top-3 left-1/2 h-6 w-24 -translate-x-1/2 -rotate-2 rounded-sm opacity-80" aria-hidden="true" />

              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-chart-2">Sample preview</p>
                  <p className="mt-1 font-heading text-2xl font-semibold leading-tight">4 days in Udaipur</p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <CalendarDays className="size-3.5" aria-hidden="true" /> 2 travellers · Leisure · ₹35,000 budget
                  </p>
                </div>
                <div className="flex size-12 shrink-0 -rotate-6 flex-col items-center justify-center rounded-full border-2 border-dashed border-chart-2/60 text-center text-[8px] font-semibold uppercase leading-tight tracking-wider text-chart-2">
                  Est.
                  <br />
                  only
                </div>
              </div>

              <div className="mt-5 space-y-2.5">
                {PREVIEW_DAYS.map((item) => (
                  <div key={item.day} className="rounded-xl border border-border/80 bg-background/60 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold">
                        <span className="mr-1.5 inline-flex size-5 items-center justify-center rounded-md bg-primary text-[10px] font-bold text-primary-foreground">{item.day}</span>
                        {item.title}
                      </p>
                      <span className="shrink-0 text-xs font-medium tabular-nums text-muted-foreground">{item.cost}</span>
                    </div>
                    <p className="mt-1.5 truncate text-[11px] text-muted-foreground">{item.stops.join(" · ")}</p>
                  </div>
                ))}
              </div>

              <div className="mt-5 rounded-xl bg-secondary/70 p-3.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium">Estimated total for 2</span>
                  <span className="font-heading text-lg font-semibold">₹32,500</span>
                </div>
                <div className="mt-2.5 flex h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                  <span className="w-[36%] bg-chart-1" />
                  <span className="w-[24%] bg-chart-2" />
                  <span className="w-[20%] bg-chart-3" />
                  <span className="w-[12%] bg-chart-4" />
                  <span className="w-[8%] bg-chart-5" />
                </div>
                <p className="mt-2 text-[11px] text-muted-foreground">
                  About ₹16,250 per person · ₹2,500 under budget · all figures are estimates
                </p>
              </div>
            </div>

            <div className="absolute -bottom-6 -left-3 hidden rotate-[-4deg] rounded-xl border border-border bg-card px-3.5 py-2.5 text-xs paper-shadow sm:flex sm:items-center sm:gap-2">
              <span className="flex size-7 items-center justify-center rounded-full bg-chart-1/15 text-chart-1">
                <MapPinned className="size-4" aria-hidden="true" />
              </span>
              <span>
                <span className="block font-semibold">Map included</span>
                <span className="text-[11px] text-muted-foreground">Filter markers by day</span>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------ How it works ------------------------ */}
      <section id="how-it-works" className="border-y border-border/70 bg-card/60">
        <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-chart-2">How it works</p>
            <h2 className="mt-3 font-heading text-3xl font-semibold sm:text-4xl">From a blank page to a full itinerary in three steps.</h2>
          </div>

          <ol className="mt-10 grid gap-5 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <li key={step.title}>
                <Card className="h-full rounded-2xl border border-border/80 bg-background/70">
                  <CardContent className="flex h-full flex-col gap-4 p-6">
                    <div className="flex items-center justify-between">
                      <span className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <step.icon className="size-5" aria-hidden="true" />
                      </span>
                      <span className="font-heading text-4xl font-light text-muted-foreground/40">0{index + 1}</span>
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold">{step.title}</h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{step.body}</p>
                    </div>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ------------------------------- Features --------------------------- */}
      <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-chart-2">What is inside</p>
            <h2 className="mt-3 font-heading text-3xl font-semibold sm:text-4xl">A practical plan, not a wall of text.</h2>
          </div>
          <p className="max-w-sm text-sm text-muted-foreground">
            Every trip comes with the details you would otherwise juggle between five tabs and a notes app.
          </p>
        </div>

        <div className="mt-10 grid gap-5 md:grid-cols-6">
          {/* Regenerate a day */}
          <Card className="rounded-2xl border-border/80 md:col-span-4">
            <CardContent className="grid gap-6 p-6 sm:grid-cols-[1.1fr_0.9fr] sm:items-center">
              <div>
                <span className="flex size-10 items-center justify-center rounded-xl bg-chart-2/15 text-chart-2">
                  <RefreshCw className="size-5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-xl font-semibold">Not feeling day two? Regenerate just that day.</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  Ask for fresh ideas for a single day without touching the rest of your plan. The budget is
                  recalculated automatically and the map updates for that day only.
                </p>
              </div>
              <div className="space-y-2.5 rounded-xl border border-dashed border-border bg-background/60 p-4" aria-hidden="true">
                <div className="flex items-center justify-between rounded-lg bg-card px-3 py-2 text-xs ring-1 ring-border/70">
                  <span className="font-medium">Day 1 · Old town &amp; first tastes</span>
                  <span className="text-muted-foreground">kept</span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-primary px-3 py-2 text-xs text-primary-foreground shadow-sm">
                  <span className="font-medium">Day 2 · Lakes, lanes &amp; markets</span>
                  <RefreshCw className="size-3.5" />
                </div>
                <div className="flex items-center justify-between rounded-lg bg-card px-3 py-2 text-xs ring-1 ring-border/70">
                  <span className="font-medium">Day 3 · A slower day out</span>
                  <span className="text-muted-foreground">kept</span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Budget */}
          <Card className="rounded-2xl border-border/80 md:col-span-2">
            <CardContent className="p-6">
              <span className="flex size-10 items-center justify-center rounded-xl bg-chart-1/15 text-chart-1">
                <Wallet className="size-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-xl font-semibold">Budget maths, done in code</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                The AI estimates each line; totals and per-person costs are calculated by the app and flagged
                when you go over budget.
              </p>
              <div className="mt-5 space-y-2.5 rounded-xl bg-background/60 p-3.5 text-xs ring-1 ring-border/70">
                {BUDGET_ROWS.map((row) => (
                  <div key={row.label}>
                    <div className="flex justify-between">
                      <span>{row.label}</span>
                      <span className="font-medium tabular-nums">{row.value}</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                      <span className={`block h-full rounded-full ${row.color}`} style={{ width: row.width }} />
                    </div>
                  </div>
                ))}
                <p className="pt-1 text-[11px] text-muted-foreground">Sample breakdown · estimates only</p>
              </div>
            </CardContent>
          </Card>

          {/* Map */}
          <Card className="rounded-2xl border-border/80 md:col-span-2">
            <CardContent className="flex h-full flex-col p-6">
              <span className="flex size-10 items-center justify-center rounded-xl bg-chart-4/15 text-chart-4">
                <Route className="size-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-xl font-semibold">A map with day filters</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Activity locations are geocoded on the server and plotted on OpenStreetMap. Filter markers by day;
                skipped places are listed, never guessed.
              </p>
              <div className="map-grid relative mt-5 h-32 overflow-hidden rounded-xl border border-border/70">
                <svg viewBox="0 0 240 128" className="absolute inset-0 h-full w-full" role="presentation" aria-hidden="true">
                  <path d="M30 96 C 70 30, 110 110, 150 62 S 200 50, 214 30" fill="none" stroke="var(--color-chart-2)" strokeWidth="2.5" strokeDasharray="5 6" strokeLinecap="round" />
                  <circle cx="30" cy="96" r="9" fill="var(--color-chart-1)" stroke="#fff" strokeWidth="2" />
                  <circle cx="150" cy="62" r="9" fill="var(--color-chart-2)" stroke="#fff" strokeWidth="2" />
                  <circle cx="214" cy="30" r="9" fill="var(--color-chart-3)" stroke="#fff" strokeWidth="2" />
                </svg>
                <span className="absolute bottom-2 left-2 rounded bg-background/85 px-1.5 py-0.5 text-[10px] text-muted-foreground">
                  Straight lines — not actual roads
                </span>
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">Sample map · © OpenStreetMap contributors</p>
            </CardContent>
          </Card>

          {/* Share */}
          <Card className="rounded-2xl border-border/80 md:col-span-2">
            <CardContent className="p-6">
              <span className="flex size-10 items-center justify-center rounded-xl bg-chart-5/15 text-chart-5">
                <Link2 className="size-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-xl font-semibold">Share the plan, not your details</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Send a read-only link with an unguessable token. It shows the itinerary, budget and map — never
                your email, home city or account. Revoke it any time.
              </p>
              <div className="mt-5 flex items-center gap-2 rounded-xl bg-background/60 px-3 py-2.5 font-mono text-[11px] text-muted-foreground ring-1 ring-border/70">
                <ShieldCheck className="size-4 shrink-0 text-chart-1" aria-hidden="true" />
                <span className="truncate">/share/8Kx2…revocable</span>
              </div>
            </CardContent>
          </Card>

          {/* Request not booking */}
          <Card className="rounded-2xl border-border/80 md:col-span-2">
            <CardContent className="flex h-full flex-col p-6">
              <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <CircleDollarSign className="size-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-xl font-semibold">A request, not a payment</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Send a booking request with your details and preferred dates. It is emailed to the trip owner with
                your reference ID. No payment is taken here, and nothing is confirmed until the owner replies.
              </p>
              <div className="mt-auto pt-5" aria-hidden="true">
                <div className="rounded-xl border border-dashed border-border bg-background/60 p-3.5 text-center">
                  <Compass className="mx-auto size-5 text-chart-2" />
                  <p className="mt-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Reference ID</p>
                  <p className="mt-0.5 font-mono text-sm">RW-7K2M9Q4A</p>
                  <Badge variant="secondary" className="mt-2 text-[10px]">Request only</Badge>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* ------------------------------- Honesty ---------------------------- */}
      <section className="border-y border-border/70 bg-card/60">
        <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-chart-2">Straight talk</p>
            <h2 className="mt-3 font-heading text-3xl font-semibold sm:text-4xl">Helpful, without pretending to be a travel agency.</h2>
            <p className="mt-4 max-w-lg text-sm leading-relaxed text-muted-foreground">
              AI is good at putting a sensible day together. It is not a live booking system. Roamwise is built
              around that difference, so you can use the plan without being misled.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-border/80 bg-background/70 p-5">
              <p className="flex items-center gap-2 text-sm font-semibold">
                <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-primary"><Check className="size-3.5" aria-hidden="true" /></span>
                What you get
              </p>
              <ul className="mt-3 space-y-2.5 text-sm text-muted-foreground">
                <li>Day-by-day activities with estimated costs and times</li>
                <li>Budget totals and per-person cost checked in code</li>
                <li>An OpenStreetMap view with a day filter</li>
                <li>A shareable read-only link you can revoke</li>
              </ul>
            </div>
            <div className="rounded-2xl border border-border/80 bg-background/70 p-5">
              <p className="flex items-center gap-2 text-sm font-semibold">
                <span className="flex size-6 items-center justify-center rounded-full bg-destructive/10 text-destructive"><X className="size-3.5" aria-hidden="true" /></span>
                What it never does
              </p>
              <ul className="mt-3 space-y-2.5 text-sm text-muted-foreground">
                <li>Invent hotel room availability or star ratings</li>
                <li>Present prices or timings as confirmed facts</li>
                <li>Fake a booking confirmation or take payment</li>
                <li>Draw route lines as if they were real roads</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* --------------------------------- CTA ------------------------------ */}
      <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="hero-canvas relative overflow-hidden rounded-3xl border border-border px-6 py-12 text-center paper-shadow sm:px-12 sm:py-16">
          <div className="dotted-grid pointer-events-none absolute inset-0 opacity-40" aria-hidden="true" />
          <div className="relative mx-auto max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-chart-2">Where to next?</p>
            <h2 className="mt-3 font-heading text-3xl font-semibold sm:text-5xl">Give your next trip a proper plan.</h2>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              Tell us the destination, the dates and the budget. We will handle the day-by-day part.
            </p>
            <Button asChild size="lg" className="mt-7 h-12 rounded-xl px-7 text-base shadow-lg shadow-primary/15">
              <Link href="/plan">
                Start planning <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
            <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
              <MapPinned className="size-3.5" aria-hidden="true" /> Free to try · Sign in with Google or email
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
