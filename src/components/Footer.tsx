import Link from "next/link";
import { PayanamLogo } from "@/components/payanam-logo";

export function Footer() {
  return (
    <footer className="mt-auto border-t border-white/10 bg-[#111111] text-[#FAFAFA] print:hidden">
      <div className="container-page grid gap-10 py-12 md:grid-cols-[1.6fr_1fr_1fr] md:py-16">
        <div className="space-y-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-[#F59E0B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#111111]"
          >
            <PayanamLogo className="size-9" />
            <span className="font-heading text-xl font-semibold">Payanam</span>
          </Link>
          <p className="max-w-sm text-sm leading-relaxed text-[#D4D4D4]">
            Unga payanam, engal plan — a day-by-day AI trip planner for travellers who like a plan. All prices and
            timings are estimates; always double-check before you go.
          </p>
        </div>

        <div className="space-y-3 text-sm">
          <p className="eyebrow text-[#F59E0B]">Plan</p>
          <ul className="space-y-1.5">
            <li>
              <Link
                href="/plan"
                className="inline-flex min-h-6 items-center rounded-sm text-[#F5F5F5] transition-colors hover:text-[#F59E0B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F59E0B]"
              >
                Plan a trip
              </Link>
            </li>
            <li>
              <Link
                href="/trips"
                className="inline-flex min-h-6 items-center rounded-sm text-[#F5F5F5] transition-colors hover:text-[#F59E0B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F59E0B]"
              >
                Saved trips
              </Link>
            </li>
            <li>
              <Link
                href="/login"
                className="inline-flex min-h-6 items-center rounded-sm text-[#F5F5F5] transition-colors hover:text-[#F59E0B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F59E0B]"
              >
                Sign in
              </Link>
            </li>
          </ul>
        </div>

        <div className="space-y-3 text-sm">
          <p className="eyebrow text-[#F59E0B]">Good to know</p>
          <ul className="space-y-2.5 text-[oklch(0.8_0.015_95)]">
            <li>Booking requests are not confirmed bookings.</li>
            <li>No payments are collected in this app.</li>
            <li>Map rendering by MapLibre · data © OpenStreetMap contributors.</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="container-page flex flex-col gap-1 py-5 text-xs text-[oklch(0.75_0.015_95)] sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} Payanam · Unga payanam, engal plan</span>
          <span>Itineraries are AI-generated estimates, not live availability.</span>
        </div>
      </div>
    </footer>
  );
}
