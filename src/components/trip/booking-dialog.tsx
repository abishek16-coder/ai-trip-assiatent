"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  CalendarCheck,
  LoaderCircle,
  MailCheck,
  ShieldCheck,
  Ticket,
  TriangleAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/context/auth-context";
import { formatDateRange, formatTimestamp } from "@/lib/dates";
import {
  bookingRequestSchema,
  bookingSchema,
  MAX_TRAVELLERS,
  type Booking,
  type Trip,
} from "@/lib/schemas";
import { formatInr } from "@/lib/utils";
import { zodFieldErrors } from "@/lib/zod-errors";

type Submitted = {
  booking: Booking;
  emailMode: "gmail" | "mock";
  emailWarning: string | null;
};

/**
 * Booking REQUEST form. It never confirms or charges anything: the request is
 * saved with status "new" and an email is sent to the travel desk
 * (OWNER_EMAIL) with the customer's address as Reply-To. On email failure the
 * request is kept, marked "email_failed", and the traveller still receives a
 * reference ID. Mount only while open so defaults always reflect the trip.
 */
export function BookingDialog({
  trip,
  onClose,
  onBooked,
}: {
  trip: Trip;
  onClose: () => void;
  onBooked?: (booking: Booking, emailWarning: string | null) => void;
}) {
  const { user, authedFetch } = useAuth();
  const totalDays = trip.days.length;

  const defaultDates = useMemo(() => {
    const range = formatDateRange(trip.input.startDate, trip.input.endDate);
    return `${range} (${totalDays} day${totalDays === 1 ? "" : "s"})`;
  }, [trip.input.startDate, trip.input.endDate, totalDays]);

  const [name, setName] = useState(user?.name ?? "");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState(user?.email ?? "");
  const [travellers, setTravellers] = useState(String(trip.input.travellers));
  const [preferredDates, setPreferredDates] = useState(defaultDates);
  const [notes, setNotes] = useState("");
  const [consent, setConsent] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<Submitted | null>(null);

  const parsedTravellers = travellers.trim() === "" ? Number.NaN : Number(travellers);
  const closed = () => {
    if (!submitting) onClose();
  };

  // Clear a field's error (and the summary banner) as soon as the traveller edits it.
  const clearError = (field: string) => {
    setFieldErrors((previous) => {
      if (!(field in previous)) return previous;
      const next = { ...previous };
      delete next[field];
      return next;
    });
    setFormError(null);
  };

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setFormError(null);
    const parsed = bookingRequestSchema.safeParse({
      name,
      phone,
      email,
      travellers: parsedTravellers,
      preferredDates,
      notes,
      consent,
    });
    if (!parsed.success) {
      setFieldErrors(zodFieldErrors(parsed.error, true));
      setFormError("Please fix the highlighted fields and try again.");
      return;
    }
    setFieldErrors({});
    setSubmitting(true);

    try {
      const response = await authedFetch(`/api/trips/${encodeURIComponent(trip.id)}/booking`, {
        method: "POST",
        body: JSON.stringify(parsed.data),
      });
      const payload = (await response.json().catch(() => null)) as
        | {
            booking?: unknown;
            emailMode?: string;
            emailWarning?: string | null;
            error?: string;
            fieldErrors?: Record<string, string>;
          }
        | null;

      if (response.status === 401) {
        setFormError("Your session has expired. Close this dialog, sign in again, then send your request.");
        return;
      }
      if (response.status === 404) {
        setFormError("This trip no longer exists. It may have been deleted in another tab.");
        return;
      }
      if (response.status === 429) {
        setFormError(payload?.error ?? "You have sent several booking requests recently. Please wait a little and try again.");
        return;
      }
      if (!response.ok) {
        if (payload?.fieldErrors) setFieldErrors(payload.fieldErrors);
        setFormError(payload?.error ?? "Could not send your booking request right now. Please try again.");
        return;
      }

      const parsedBooking = payload?.booking ? bookingSchema.safeParse(payload.booking) : null;
      if (!parsedBooking?.success) {
        console.error("[booking] Unexpected response shape from server", payload);
        setFormError(
          "Your request may have been saved, but the response could not be read. Please wait a moment and check before sending it again.",
        );
        return;
      }

      const next: Submitted = {
        booking: parsedBooking.data,
        emailMode: payload?.emailMode === "mock" ? "mock" : "gmail",
        emailWarning: payload?.emailWarning ?? null,
      };
      setSubmitted(next);
      onBooked?.(next.booking, next.emailWarning);
    } catch (error) {
      console.error("[booking] submit failed", error);
      setFormError("Network error — check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const emailFailed = submitted
    ? submitted.booking.status === "email_failed" ||
      submitted.booking.emailStatus === "failed" ||
      Boolean(submitted.emailWarning)
    : false;
  const emailMock = submitted?.booking.emailStatus === "mock";

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) closed();
      }}
    >
      <DialogContent
        className="max-h-[min(92dvh,860px)] gap-0 overflow-y-auto p-0 sm:max-w-lg"
        data-testid="booking-dialog"
      >
        {submitted ? (
          <>
            <div className="flex flex-col gap-4 p-5 sm:p-6" data-testid="booking-success">
              <DialogHeader className="items-center gap-2 text-center">
                <span
                  className={`animate-pop flex size-16 items-center justify-center rounded-full ${
                    emailFailed
                      ? "bg-amber-soft text-primary ring-1 ring-accent/60"
                      : "bg-primary text-primary-foreground ring-4 ring-accent/25"
                  }`}
                  aria-hidden="true"
                >
                  <svg viewBox="0 0 52 52" className="size-9" fill="none">
                    <circle cx="26" cy="26" r="22" stroke="currentColor" strokeOpacity="0.3" strokeWidth="2" />
                    <path
                      d="M15 27 l7 7 l15 -16"
                      stroke="currentColor"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray="48"
                      className="animate-[draw-check_0.55s_cubic-bezier(0.2,0.8,0.25,1)_0.18s_both]"
                    />
                  </svg>
                </span>
                <DialogTitle className="type-h4 mt-1">{emailFailed ? "Request saved" : "Request sent"}</DialogTitle>
                <DialogDescription className="text-center text-sm leading-relaxed">
                  {emailFailed
                    ? "Your booking request is saved, but the automatic notification email did not go through."
                    : "Your booking request has been recorded. Keep your reference ID for any follow-up."}
                </DialogDescription>
              </DialogHeader>

              <div className="rounded-2xl border border-accent/60 bg-amber-soft/60 px-4 py-4 text-center">
                <p className="eyebrow text-muted-foreground">Your reference ID</p>
                <p
                  className="mt-1.5 font-mono text-2xl font-bold tracking-wider text-foreground sm:text-3xl"
                  data-testid="booking-reference"
                >
                  {submitted.booking.referenceId}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Received {formatTimestamp(submitted.booking.createdAt)}
                </p>
              </div>

              {emailFailed ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-amber-600/30 bg-amber-500/10 px-3.5 py-3 text-xs leading-relaxed text-amber-950 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-100"
                  data-testid="booking-email-warning"
                >
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <p>
                    <span className="font-semibold">Email not delivered — request kept.</span>{" "}
                    {submitted.emailWarning ??
                      "We could not email the travel desk automatically. Keep your reference ID and contact us directly to make sure your request is seen."}
                  </p>
                </div>
              ) : emailMock ? (
                <div
                  className="flex items-start gap-2.5 rounded-xl border border-dashed border-accent/70 bg-amber-soft/50 px-3.5 py-3 text-xs leading-relaxed"
                  data-testid="booking-email-mock-note"
                >
                  <MailCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                  <p>
                    <span className="font-semibold">Demo mode (mock email).</span> The request was saved, and the
                    notification email was written to the server log instead of being sent. Configure{" "}
                    <code className="rounded bg-background/70 px-1 font-mono">GMAIL_USER</code> and{" "}
                    <code className="rounded bg-background/70 px-1 font-mono">GMAIL_APP_PASSWORD</code> to send it for real.
                  </p>
                </div>
              ) : (
                <div
                  className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/40 px-3.5 py-3 text-xs leading-relaxed"
                  data-testid="booking-email-sent-note"
                >
                  <MailCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                  <p>
                    <span className="font-semibold">Notification email sent.</span> The travel desk received your request
                    and can reply directly to <span className="font-medium">{submitted.booking.email}</span>.
                  </p>
                </div>
              )}

              <ul className="flex flex-col gap-2 rounded-xl border border-border bg-muted/40 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
                <li className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <span>
                    <span className="font-medium text-foreground">This is a request, not a confirmed booking.</span> No
                    payment has been collected, and no prices, hotels or activities are reserved.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Ticket className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <span>
                    <span className="font-medium text-foreground">{trip.title}</span> · {defaultDates} ·{" "}
                    {submitted.booking.travellers} traveller{submitted.booking.travellers === 1 ? "" : "s"} · preferred
                    dates: {submitted.booking.preferredDates}
                  </span>
                </li>
              </ul>
            </div>
            <DialogFooter className="border-t border-border/70 bg-muted/50 px-5 py-4 sm:px-6">
              <Button type="button" className="h-10 px-5" onClick={onClose} data-testid="booking-done">
                Done
              </Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="flex flex-col">
            <div className="flex flex-col gap-4 p-5 sm:p-6">
              <DialogHeader>
                <DialogTitle className="type-h4">Request a booking</DialogTitle>
                <DialogDescription className="leading-relaxed">
                  Send a request for this itinerary. It is <span className="font-medium text-foreground">not a confirmed booking</span>{" "}
                  and no payment is taken — the travel desk will reply to you directly by email or phone.
                </DialogDescription>
              </DialogHeader>

              <div className="flex items-start gap-3 rounded-xl border border-border bg-muted/40 px-4 py-3 text-xs">
                <CalendarCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground">{trip.title}</p>
                  <p className="mt-0.5 leading-relaxed text-muted-foreground">
                    {formatDateRange(trip.input.startDate, trip.input.endDate)} · {totalDays} day
                    {totalDays === 1 ? "" : "s"} · estimated {formatInr(trip.budget.totalEstimatedCost)} for{" "}
                    {trip.input.travellers} traveller{trip.input.travellers === 1 ? "" : "s"} (estimate, not a quote)
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="booking-name">Your name</Label>
                <Input
                  id="booking-name"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    clearError("name");
                  }}
                  autoComplete="name"
                  placeholder="Asha Patel"
                  maxLength={80}
                  className="h-10"
                  aria-invalid={Boolean(fieldErrors.name)}
                  aria-describedby={fieldErrors.name ? "booking-name-error" : undefined}
                  data-testid="booking-name"
                  disabled={submitting}
                />
                {fieldErrors.name ? (
                  <p id="booking-name-error" role="alert" className="text-xs text-destructive" data-testid="booking-name-error">
                    {fieldErrors.name}
                  </p>
                ) : null}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="booking-phone">Phone number</Label>
                  <Input
                    id="booking-phone"
                    type="tel"
                    value={phone}
                    onChange={(event) => {
                      setPhone(event.target.value);
                      clearError("phone");
                    }}
                    autoComplete="tel"
                    placeholder="+91 98765 43210"
                    maxLength={20}
                    className="h-10"
                    aria-invalid={Boolean(fieldErrors.phone)}
                    aria-describedby={fieldErrors.phone ? "booking-phone-error" : undefined}
                    data-testid="booking-phone"
                    disabled={submitting}
                  />
                  {fieldErrors.phone ? (
                    <p id="booking-phone-error" role="alert" className="text-xs text-destructive" data-testid="booking-phone-error">
                      {fieldErrors.phone}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="booking-email">Email</Label>
                  <Input
                    id="booking-email"
                    type="email"
                    inputMode="email"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      clearError("email");
                    }}
                    autoComplete="email"
                    placeholder="you@example.com"
                    maxLength={160}
                    className="h-10"
                    aria-invalid={Boolean(fieldErrors.email)}
                    aria-describedby={fieldErrors.email ? "booking-email-error" : undefined}
                    data-testid="booking-email"
                    disabled={submitting}
                  />
                  {fieldErrors.email ? (
                    <p id="booking-email-error" role="alert" className="text-xs text-destructive">
                      {fieldErrors.email}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="booking-travellers">Travellers</Label>
                  <Input
                    id="booking-travellers"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={MAX_TRAVELLERS}
                    step={1}
                    value={travellers}
                    onChange={(event) => {
                      setTravellers(event.target.value);
                      clearError("travellers");
                    }}
                    className="h-10"
                    aria-invalid={Boolean(fieldErrors.travellers)}
                    aria-describedby={fieldErrors.travellers ? "booking-travellers-error" : undefined}
                    data-testid="booking-travellers"
                    disabled={submitting}
                  />
                  {fieldErrors.travellers ? (
                    <p id="booking-travellers-error" role="alert" className="text-xs text-destructive">
                      {fieldErrors.travellers}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="booking-dates">Preferred dates</Label>
                  <Input
                    id="booking-dates"
                    value={preferredDates}
                    onChange={(event) => {
                      setPreferredDates(event.target.value);
                      clearError("preferredDates");
                    }}
                    maxLength={120}
                    className="h-10"
                    aria-invalid={Boolean(fieldErrors.preferredDates)}
                    aria-describedby={fieldErrors.preferredDates ? "booking-dates-error" : undefined}
                    data-testid="booking-dates"
                    disabled={submitting}
                  />
                  {fieldErrors.preferredDates ? (
                    <p id="booking-dates-error" role="alert" className="text-xs text-destructive">
                      {fieldErrors.preferredDates}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="booking-notes">
                  Notes <span className="font-normal text-muted-foreground">(optional)</span>
                </Label>
                <Textarea
                  id="booking-notes"
                  value={notes}
                  onChange={(event) => {
                    setNotes(event.target.value);
                    clearError("notes");
                  }}
                  rows={3}
                  maxLength={1000}
                  placeholder="Flexible dates, room or meal preferences, anything the travel desk should know…"
                  className="min-h-20"
                  aria-invalid={Boolean(fieldErrors.notes)}
                  aria-describedby={fieldErrors.notes ? "booking-notes-error" : undefined}
                  data-testid="booking-notes"
                  disabled={submitting}
                />
                {fieldErrors.notes ? (
                  <p id="booking-notes-error" role="alert" className="text-xs text-destructive">
                    {fieldErrors.notes}
                  </p>
                ) : null}
              </div>

              <div
                className={`rounded-xl border px-3.5 py-3 text-xs leading-relaxed ${
                  fieldErrors.consent ? "border-destructive/40 bg-destructive/5" : "border-border bg-background/60"
                }`}
              >
                <label htmlFor="booking-consent" className="flex cursor-pointer items-start gap-2.5">
                  <input
                    id="booking-consent"
                    type="checkbox"
                    checked={consent}
                    onChange={(event) => {
                      setConsent(event.target.checked);
                      clearError("consent");
                    }}
                    className="mt-0.5 size-4 shrink-0 accent-primary"
                    aria-invalid={Boolean(fieldErrors.consent)}
                    aria-describedby={fieldErrors.consent ? "booking-consent-error" : undefined}
                    data-testid="booking-consent"
                    disabled={submitting}
                  />
                  <span className="text-muted-foreground">
                    I agree that these details (name, email, phone, dates and notes) are shared with the travel desk so
                    they can reply about this request. I understand this is a request only, not a confirmed booking or
                    payment.
                  </span>
                </label>
                {fieldErrors.consent ? (
                  <p id="booking-consent-error" role="alert" className="mt-1.5 pl-6 text-xs font-medium text-destructive">
                    {fieldErrors.consent}
                  </p>
                ) : null}
              </div>

              {formError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs leading-relaxed text-destructive"
                  data-testid="booking-error"
                >
                  <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              ) : null}
            </div>

            <DialogFooter className="border-t border-border/70 bg-muted/50 px-5 py-4 sm:px-6">
              <DialogClose asChild>
                <Button type="button" variant="outline" className="h-10 px-4" disabled={submitting} data-testid="booking-cancel">
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" className="h-10 px-4" disabled={submitting} data-testid="booking-submit">
                {submitting ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <CalendarCheck aria-hidden="true" />}
                {submitting ? "Sending request…" : "Send booking request"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
