import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { HeroSearch } from "@/components/home/hero-search";
import { HeroGlobe } from "@/components/home/hero-globe";
import { LandingIntro } from "@/components/home/landing-intro";
import { Reveal } from "@/components/motion/reveal";
import { Button } from "@/components/ui/button";

const DESTINATIONS = [
  {
    name: "Udaipur",
    query: "Udaipur, Rajasthan",
    meta: "Rajasthan · 4 days",
    line: "Lakes, palaces, and slow evenings.",
    image: "/destinations/udaipur.jpg",
    alt: "City Palace and Lake Pichola in Udaipur",
  },
  {
    name: "Leh–Ladakh",
    query: "Leh, Ladakh",
    meta: "Himalaya · 6 days",
    line: "High passes and quiet monasteries.",
    image: "/destinations/ladakh.jpg",
    alt: "Mountain road through the Zanskar Range in Ladakh",
  },
  {
    name: "Kerala",
    query: "Alleppey, Kerala",
    meta: "Backwaters · 5 days",
    line: "Houseboats, palms, and long lunches.",
    image: "/destinations/kerala.jpg",
    alt: "Traditional houseboat on the Kerala backwaters",
  },
  {
    name: "Goa",
    query: "Goa",
    meta: "Konkan coast · 4 days",
    line: "Sunset beaches and quiet coves.",
    image: "/destinations/goa.jpg",
    alt: "Palolem Beach coastline in South Goa",
  },
];

const STEPS = [
  {
    num: "01",
    title: "Set your trip",
    body: "Destination, dates, travellers, and total budget in INR.",
  },
  {
    num: "02",
    title: "Review the plan",
    body: "Day-by-day stops, cost estimates, weather, and a live map.",
  },
  {
    num: "03",
    title: "Refine or share",
    body: "Regenerate any day, share a read-only link, or request a booking.",
  },
];

const CAPABILITIES = [
  {
    title: "Regenerate any day",
    body: "Swap a single day for fresh ideas without altering the rest of your itinerary.",
  },
  {
    title: "Budget checked in code",
    body: "Category and per-person totals are computed deterministically against your limit.",
  },
  {
    title: "Geocoded map & routes",
    body: "Stops are placed via Google Places and connected with Mapbox driving routes.",
  },
  {
    title: "Revocable share links",
    body: "Share your itinerary read-only while keeping your email and notes private.",
  },
];

export default function HomePage() {
  return (
    <>
      <LandingIntro />

      {/* ------------------------------- Hero ------------------------------- */}
      <section className="hero-stage relative overflow-hidden">
        <div className="atlas-grid pointer-events-none absolute inset-0 opacity-[0.07]" aria-hidden="true" />
        <div
          className="pointer-events-none absolute right-[-6%] top-1/2 size-[600px] -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(245,158,11,0.16)_0%,rgba(245,158,11,0.05)_45%,transparent_70%)] blur-2xl xl:size-[700px]"
          aria-hidden="true"
        />

        <div className="container-page relative py-10 sm:py-12 lg:py-14">
          <div className="grid items-center gap-8 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)] xl:gap-10">
            <div className="relative z-10 animate-in fade-in slide-in-from-bottom-4 duration-700">
              <p className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground sm:text-sm">
                <span className="size-2 rounded-full bg-accent" aria-hidden="true" />
                Unga payanam, engal plan
              </p>
              <h1 className="mt-3 font-heading text-5xl font-semibold leading-[1.04] tracking-tight text-foreground sm:text-6xl lg:text-[4.25rem]">
                Your next trip,
                <br />
                planned <em className="font-medium italic text-accent-ink">day by day</em>.
              </h1>

              <HeroSearch />

              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground sm:text-sm">
                <span className="font-mono uppercase tracking-wider text-foreground/70">Popular:</span>
                {["Udaipur", "Ladakh", "Kerala", "Goa", "Munnar"].map((place) => (
                  <Link
                    key={place}
                    href={`/plan?destination=${encodeURIComponent(place)}`}
                    className="inline-flex min-h-6 items-center rounded-full border border-border bg-card px-3 py-1 font-medium text-foreground transition-colors hover:border-accent hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                  >
                    {place}
                  </Link>
                ))}
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border/80 pt-5 text-sm text-muted-foreground">
                <span>1–14 day itineraries</span>
                <span aria-hidden="true">·</span>
                <span>Live map &amp; routes</span>
                <span aria-hidden="true">·</span>
                <span>INR budget breakdown</span>
                <span aria-hidden="true">·</span>
                <span>No payments</span>
              </div>
            </div>

            {/* At xl the globe stage is slightly larger than its 0.7fr column and
                bleeds into the gap/outer margin (centered on the same point) so the
                Earth reads as the hero's main visual without crowding the copy. */}
            <div className="relative z-0 mx-auto w-full max-w-[360px] animate-in fade-in zoom-in-95 duration-700 sm:max-w-[430px] lg:max-w-[530px] xl:-my-12 xl:-ml-7 xl:-mr-[clamp(16px,calc(16px_+_(100vw_-_1280px)*0.4),84px)] xl:w-auto xl:max-w-none">
              <HeroGlobe />
              <div
                className="pointer-events-none absolute bottom-5 left-2 hidden rounded-xl border border-border bg-white/95 px-3.5 py-2.5 shadow-md backdrop-blur-sm sm:block xl:bottom-8 xl:left-12 dark:bg-card/95"
                aria-hidden="true"
              >
                <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                  <span className="size-2 animate-pulse rounded-full bg-accent" />
                  <span>DEL → GOA · 4 days</span>
                </div>
                <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">Est. ₹34,500 · 2 travellers</p>
              </div>
              <span className="sr-only">Interactive 3D Earth globe with travel routes.</span>
            </div>
          </div>
        </div>
      </section>

      {/* --------------------------- Destinations --------------------------- */}
      <section className="container-page py-12 md:py-14" aria-labelledby="destinations-heading">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-muted-foreground sm:text-sm">
              Destinations
            </p>
            <h2 id="destinations-heading" className="mt-1.5 font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
              Start with a classic route
            </h2>
          </div>
          <Link
            href="/plan"
            className="inline-flex items-center gap-1.5 text-base font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground"
          >
            Plan any destination <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {DESTINATIONS.map((destination, index) => (
            <Reveal key={destination.name} index={index}>
              <Link
                href={`/plan?destination=${encodeURIComponent(destination.query)}`}
                className="group block overflow-hidden rounded-2xl border border-border bg-card p-2.5 transition-all duration-300 hover:-translate-y-1 hover:border-foreground/25 hover:shadow-lg outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                <div className="relative aspect-[3/4] overflow-hidden rounded-xl bg-muted">
                  <Image
                    src={destination.image}
                    alt={destination.alt}
                    fill
                    sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
                    className="object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                  />
                </div>
                <div className="px-1.5 pb-1 pt-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-heading text-xl font-semibold leading-snug text-foreground">
                      {destination.name}
                    </h3>
                    <span className="shrink-0 font-mono text-xs text-muted-foreground">{destination.meta}</span>
                  </div>
                  <p className="mt-1 line-clamp-1 text-sm text-muted-foreground">{destination.line}</p>
                  <span className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-foreground transition-transform duration-200 group-hover:translate-x-1">
                    Plan it <ArrowRight className="size-3.5" aria-hidden="true" />
                  </span>
                </div>
              </Link>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ------------------------------ How it works ------------------------ */}
      <section id="how-it-works" className="border-y border-border">
        <div className="container-page py-12 md:py-14">
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-muted-foreground sm:text-sm">How it works</p>
          <h2 className="mt-1.5 font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
            Three steps to your itinerary
          </h2>

          <ol className="relative mt-8 grid gap-7 md:grid-cols-3 md:gap-8">
            {/* Route rail linking the three steps on wider screens. */}
            <span
              className="pointer-events-none absolute inset-x-0 top-4 hidden h-px bg-linear-to-r from-accent/70 via-border to-transparent md:block"
              aria-hidden="true"
            />
            {STEPS.map((step, index) => (
              <li key={step.num} className="relative">
                <Reveal index={index} className="h-full">
                  <div className="group/step h-full">
                    <span className="relative z-10 flex size-8 items-center justify-center rounded-full border border-accent/70 bg-background font-mono text-xs font-medium text-foreground shadow-[0_0_0_4px_var(--background)] transition-colors duration-300 group-hover/step:border-accent group-hover/step:bg-accent group-hover/step:text-accent-foreground">
                      {step.num}
                    </span>
                    <h3 className="mt-4 font-heading text-xl font-semibold sm:text-2xl">{step.title}</h3>
                    <p className="mt-2 max-w-[36ch] text-base leading-relaxed text-muted-foreground">{step.body}</p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ------------------------------- Capabilities ----------------------- */}
      <section className="container-page py-12 md:py-14" aria-labelledby="features-heading">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-muted-foreground sm:text-sm">Details</p>
        <h2 id="features-heading" className="mt-1.5 font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
          Built for real trips
        </h2>

        <div className="mt-8 grid gap-x-10 gap-y-7 sm:grid-cols-2">
          {CAPABILITIES.map((item, index) => (
            <Reveal key={item.title} index={index}>
              <div className="group/cap border-t border-border pt-4 transition-colors duration-200 hover:border-foreground/40">
                <div className="flex items-baseline justify-between gap-4">
                  <h3 className="font-heading text-xl font-semibold sm:text-2xl">{item.title}</h3>
                  <span className="font-mono text-xs tabular-nums text-muted-foreground transition-colors group-hover/cap:text-accent-ink">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                </div>
                <p className="mt-2 max-w-[52ch] text-base leading-relaxed text-muted-foreground">{item.body}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* --------------------------------- CTA ------------------------------ */}
      <section className="container-page pb-12 pt-2 md:pb-16" aria-labelledby="cta-heading">
        <div className="cta-stage relative isolate overflow-hidden rounded-3xl px-6 py-10 sm:px-10 sm:py-12 md:px-14">
          <div className="atlas-grid pointer-events-none absolute inset-0 -z-10 opacity-[0.08]" aria-hidden="true" />
          <svg
            className="pointer-events-none absolute -right-10 top-1/2 -z-10 hidden h-[160%] w-[46%] -translate-y-1/2 text-accent opacity-70 sm:block"
            viewBox="0 0 420 260"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M14 226 C 118 208, 150 96, 258 104 S 372 70, 406 24"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeDasharray="5 7"
            />
            <circle cx="14" cy="226" r="4.5" fill="currentColor" />
            <circle cx="406" cy="24" r="5.5" fill="currentColor" />
            <circle cx="406" cy="24" r="12" stroke="currentColor" strokeOpacity="0.35" />
          </svg>

          <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
            <div className="max-w-xl">
              <p className="eyebrow text-accent">Your next trip</p>
              <h2 id="cta-heading" className="mt-2 font-heading text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                Ready for your next trip?
              </h2>
              <p className="mt-2 text-base leading-relaxed text-zinc-300">
                Free to plan · 1–14 day itineraries · Sign in with Google or email.
              </p>
            </div>
            <Button
              asChild
              size="lg"
              className="h-12 shrink-0 px-7 text-base transition-transform duration-200 hover:-translate-y-0.5"
            >
              <Link href="/plan">
                Start planning <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
