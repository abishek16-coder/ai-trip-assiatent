"use client";

import { useState } from "react";
import { LoaderCircle, Trash2, TriangleAlert } from "lucide-react";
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
import { useAuth } from "@/context/auth-context";

/**
 * Confirmation dialog for deleting a trip. Deleting also revokes its share
 * link in the same operation, so the old URL stops working immediately.
 * Mount only while open.
 */
export function DeleteTripDialog({
  trip,
  hasShareLink,
  onClose,
  onDeleted,
}: {
  trip: { id: string; title: string };
  hasShareLink: boolean;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const { authedFetch } = useAuth();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    if (deleting) return;
    setDeleting(true);
    setError(null);
    try {
      const response = await authedFetch(`/api/trips/${encodeURIComponent(trip.id)}`, { method: "DELETE" });
      const payload = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;

      if (response.status === 401) {
        setError("Your session has expired. Close this dialog, sign in again, then retry.");
        return;
      }
      // 404 means it is already gone (e.g. deleted in another tab): treat as deleted.
      if (response.status === 404) {
        onDeleted();
        return;
      }
      if (!response.ok || !payload?.ok) {
        setError(payload?.error ?? "Could not delete this trip right now. Please try again.");
        return;
      }
      onDeleted();
    } catch (networkError) {
      console.error("[delete-trip] request failed", networkError);
      setError("Network error — check your connection and try again.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !deleting) onClose();
      }}
    >
      <DialogContent className="sm:max-w-md" data-testid="delete-trip-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <span className="flex size-8 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
              <Trash2 className="size-4" aria-hidden="true" />
            </span>
            Delete this trip?
          </DialogTitle>
          <DialogDescription>
            <span className="font-medium text-foreground">“{trip.title}”</span> will be permanently removed from your
            account. This cannot be undone.
          </DialogDescription>
        </DialogHeader>

        <ul className="flex flex-col gap-1.5 rounded-xl border border-border bg-muted/40 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
          <li>• The itinerary, budget, map stops and preferences are deleted.</li>
          <li>
            • {hasShareLink ? "Its public share link is revoked immediately, so the old URL stops working." : "It has no public share link."}
          </li>
          <li>• Printing or saving a copy first? Use “Print / save PDF” on the trip page.</li>
        </ul>

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs leading-relaxed text-destructive"
            data-testid="delete-trip-error"
          >
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        ) : null}

        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" className="h-9 px-4" disabled={deleting} data-testid="delete-trip-cancel">
              Keep trip
            </Button>
          </DialogClose>
          <Button
            type="button"
            variant="destructive"
            className="h-9 px-4"
            onClick={() => void handleDelete()}
            disabled={deleting}
            data-testid="delete-trip-confirm"
          >
            {deleting ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Trash2 aria-hidden="true" />}
            {deleting ? "Deleting…" : "Delete trip"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
