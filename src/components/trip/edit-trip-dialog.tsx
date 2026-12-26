"use client";

import { useMemo, useState } from "react";
import { CalendarRange, LoaderCircle, TriangleAlert, Users, Wallet } from "lucide-react";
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
import { useAuth } from "@/context/auth-context";
import { computeBudget } from "@/lib/budget";
import { formatDateRange } from "@/lib/dates";
import { MAX_TRAVELLERS, tripEditSchema, tripSchema, type Trip } from "@/lib/schemas";
import { formatInr } from "@/lib/utils";
import { zodFieldErrors } from "@/lib/zod-errors";

/**
 * Dialog for the small set of things a traveller usually wants to tweak after
 * generation: the title, number of travellers and total budget. The budget
 * totals are recalculated in code from the same AI category estimates.
 *
 * Mount only while open (`{editing ? <EditTripDialog ... /> : null}`) so the
 * form always starts from the latest saved trip.
 */
export function EditTripDialog({
  trip,
  onClose,
  onSaved,
}: {
  trip: Trip;
  onClose: () => void;
  onSaved: (trip: Trip) => void;
}) {
  const { authedFetch } = useAuth();
  const [title, setTitle] = useState(trip.title);
  const [travellers, setTravellers] = useState(String(trip.input.travellers));
  const [totalBudget, setTotalBudget] = useState(String(trip.input.totalBudget));
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const parsedNumbers = useMemo(() => {
    const parsedTravellers = travellers.trim() === "" ? Number.NaN : Number(travellers);
    const parsedBudget = totalBudget.trim() === "" ? Number.NaN : Number(totalBudget);
    return { travellers: parsedTravellers, totalBudget: parsedBudget };
  }, [travellers, totalBudget]);

  const preview = useMemo(() => {
    if (
      !Number.isInteger(parsedNumbers.travellers) ||
      parsedNumbers.travellers < 1 ||
      parsedNumbers.travellers > MAX_TRAVELLERS ||
      !Number.isInteger(parsedNumbers.totalBudget) ||
      parsedNumbers.totalBudget < 1
    ) {
      return null;
    }
    return computeBudget(trip.aiBudget, trip.days, parsedNumbers.travellers, parsedNumbers.totalBudget);
  }, [parsedNumbers, trip.aiBudget, trip.days]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    setFormError(null);
    const parsed = tripEditSchema.safeParse({
      title,
      travellers: parsedNumbers.travellers,
      totalBudget: parsedNumbers.totalBudget,
    });
    if (!parsed.success) {
      setFieldErrors(zodFieldErrors(parsed.error, true));
      return;
    }
    setFieldErrors({});
    setSaving(true);

    try {
      const response = await authedFetch(`/api/trips/${encodeURIComponent(trip.id)}`, {
        method: "PATCH",
        body: JSON.stringify(parsed.data),
      });
      const payload = (await response.json().catch(() => null)) as
        | { trip?: unknown; error?: string; fieldErrors?: Record<string, string> }
        | null;

      if (response.status === 401) {
        setFormError("Your session has expired. Close this dialog, sign in again, then retry your edit.");
        return;
      }
      if (response.status === 404) {
        setFormError("This trip no longer exists. It may have been deleted in another tab.");
        return;
      }
      if (!response.ok || !payload?.trip) {
        if (payload?.fieldErrors) setFieldErrors(payload.fieldErrors);
        setFormError(payload?.error ?? "Could not save your changes right now. Please try again.");
        return;
      }

      const updated = tripSchema.safeParse(payload.trip);
      if (!updated.success) {
        console.error("[edit-trip] server returned an unexpected trip shape", updated.error.issues.slice(0, 2));
        setFormError("The trip was saved, but the response could not be read. Reload the page to see the latest version.");
        return;
      }
      onSaved(updated.data);
    } catch (error) {
      console.error("[edit-trip] save failed", error);
      setFormError("Network error — check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose();
      }}
    >
      <DialogContent className="sm:max-w-md" data-testid="edit-trip-dialog">
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle className="text-xl">Edit trip details</DialogTitle>
            <DialogDescription>
              Change the title, traveller count or total budget. The itinerary stays the same; the budget totals are
              recalculated in code.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-trip-title">Trip title</Label>
              <Input
                id="edit-trip-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={140}
                autoComplete="off"
                aria-invalid={Boolean(fieldErrors.title)}
                aria-describedby={fieldErrors.title ? "edit-trip-title-error" : undefined}
                data-testid="edit-title"
                disabled={saving}
              />
              {fieldErrors.title ? (
                <p id="edit-trip-title-error" className="text-xs text-destructive" role="alert">
                  {fieldErrors.title}
                </p>
              ) : null}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="edit-trip-travellers">
                  <Users className="size-3.5 text-muted-foreground" aria-hidden="true" /> Travellers
                </Label>
                <Input
                  id="edit-trip-travellers"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={MAX_TRAVELLERS}
                  step={1}
                  value={travellers}
                  onChange={(event) => setTravellers(event.target.value)}
                  aria-invalid={Boolean(fieldErrors.travellers)}
                  aria-describedby={fieldErrors.travellers ? "edit-trip-travellers-error" : undefined}
                  data-testid="edit-travellers"
                  disabled={saving}
                />
                {fieldErrors.travellers ? (
                  <p id="edit-trip-travellers-error" className="text-xs text-destructive" role="alert">
                    {fieldErrors.travellers}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="edit-trip-budget">
                  <Wallet className="size-3.5 text-muted-foreground" aria-hidden="true" /> Total budget (INR)
                </Label>
                <Input
                  id="edit-trip-budget"
                  type="number"
                  inputMode="numeric"
                  min={1000}
                  step={500}
                  value={totalBudget}
                  onChange={(event) => setTotalBudget(event.target.value)}
                  aria-invalid={Boolean(fieldErrors.totalBudget)}
                  aria-describedby={fieldErrors.totalBudget ? "edit-trip-budget-error" : undefined}
                  data-testid="edit-budget"
                  disabled={saving}
                />
                {fieldErrors.totalBudget ? (
                  <p id="edit-trip-budget-error" className="text-xs text-destructive" role="alert">
                    {fieldErrors.totalBudget}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="rounded-xl border border-border bg-muted/40 px-4 py-3 text-xs" data-testid="edit-budget-preview">
              {preview ? (
                <>
                  <p className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <span className="font-medium text-foreground">
                      Estimated total {formatInr(preview.totalEstimatedCost)}
                    </span>
                    <span className="text-muted-foreground">
                      {preview.perPersonCost ? `${formatInr(preview.perPersonCost)} per person` : "—"}
                    </span>
                  </p>
                  <p
                    className={`mt-1.5 flex items-start gap-1.5 leading-relaxed ${
                      preview.withinBudget
                        ? "text-muted-foreground"
                        : "font-medium text-destructive"
                    }`}
                    data-testid="edit-over-warning"
                  >
                    {preview.withinBudget ? (
                      <CalendarRange className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>
                      {preview.withinBudget
                        ? `Within the ${formatInr(preview.totalBudget)} budget — ${formatInr(preview.remaining)} spare. Estimates only.`
                        : `Over budget by ${formatInr(preview.overBy)} — the plan still estimates ${formatInr(preview.totalEstimatedCost)} for ${formatInr(preview.totalBudget)}.`}
                    </span>
                  </p>
                </>
              ) : (
                <p className="text-muted-foreground">
                  Enter a whole number of travellers (1–{MAX_TRAVELLERS}) and a budget of at least ₹1,000 to preview the
                  new totals for {formatDateRange(trip.input.startDate, trip.input.endDate)}.
                </p>
              )}
            </div>

            {formError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs leading-relaxed text-destructive"
                data-testid="edit-error"
              >
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            ) : null}
          </div>

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" className="h-9 px-4" disabled={saving} data-testid="edit-cancel">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" className="h-9 px-4" disabled={saving} data-testid="edit-save">
              {saving ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : null}
              {saving ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
