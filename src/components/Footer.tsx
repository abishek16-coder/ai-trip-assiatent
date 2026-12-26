import Link from "next/link";
import { Compass } from "lucide-react";

export function Footer() {
  return (
    <footer className="mt-auto border-t border-border/70 bg-background/60 print:hidden">
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="space-y-3">
          <Link href="/" className="inline-flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Compass className="size-4" aria-hidden="true" />
            </span>
            <span className="font-heading text-lg font-semibold">Roamwise</span>
          </Link>
          <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
            A day-by-day AI trip planner for travellers who like a plan. All prices and timings are estimates —
            always double-check before you go.
          </p>
        </div>

        <div className="space-y-2 text-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Plan</p>
          <ul className="space-y-2">
            <li>
              <Link href="/plan" className="text-foreground/85 transition hover:text-primary">Plan a trip</Link>
            </li>
            <li>
              <Link href="/trips" className="text-foreground/85 transition hover:text-primary">Saved trips</Link>
            </li>
            <li>
              <Link href="/login" className="text-foreground/85 transition hover:text-primary">Sign in</Link>
            </li>
          </ul>
        </div>

        <div className="space-y-2 text-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Good to know</p>
          <ul className="space-y-2 text-muted-foreground">
            <li>Booking requests are not confirmed bookings.</li>
            <li>No payments are collected in this app.</li>
            <li>Map data © OpenStreetMap contributors.</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-border/60">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-1 px-4 py-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>© {new Date().getFullYear()} Roamwise · AI Trip Planner</span>
          <span>Itineraries are AI-generated estimates, not live availability.</span>
        </div>
      </div>
    </footer>
  );
}
