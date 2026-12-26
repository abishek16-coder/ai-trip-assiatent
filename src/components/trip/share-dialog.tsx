"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, ExternalLink, Globe2, Link2, LoaderCircle, Lock, Trash2, TriangleAlert } from "lucide-react";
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
import { useAuth } from "@/context/auth-context";
import { formatTimestamp } from "@/lib/dates";
import type { Trip } from "@/lib/schemas";

type SharePatch = { shareToken: string | null; shareCreatedAt: string | null };

/**
 * Create, copy, open and revoke the single read-only share link for a trip.
 * The raw token is a 192-bit random value; the share page never exposes
 * personal details or the owner's uid. Mount only while open.
 */
export function ShareDialog({
  trip,
  onClose,
  onShareChange,
}: {
  trip: Trip;
  onClose: () => void;
  onShareChange: (patch: SharePatch) => void;
}) {
  const { authedFetch } = useAuth();
  const [origin] = useState(() => (typeof window === "undefined" ? "" : window.location.origin));
  const [serverUrl, setServerUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState<"create" | "revoke" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmingRevoke, setConfirmingRevoke] = useState(false);
  const copyTimer = useRef<number | null>(null);
  const urlInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(
    () => () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    },
    [],
  );

  const token = trip.shareToken;
  const shareUrl = token ? (serverUrl ?? `${origin}/share/${token}`) : null;

  async function handleCreate() {
    if (busy) return;
    setBusy("create");
    setError(null);
    try {
      const response = await authedFetch(`/api/trips/${encodeURIComponent(trip.id)}/share`, { method: "POST" });
      const payload = (await response.json().catch(() => null)) as
        | { share?: { token: string; createdAt: string; url?: string }; error?: string }
        | null;

      if (response.status === 401) {
        setError("Your session has expired. Close this dialog, sign in again, then retry.");
        return;
      }
      if (response.status === 404) {
        setError("This trip no longer exists. It may have been deleted in another tab.");
        return;
      }
      if (!response.ok || !payload?.share?.token) {
        setError(payload?.error ?? "Could not create a share link right now. Please try again.");
        return;
      }
      if (payload.share.url) setServerUrl(payload.share.url.replace(/\/+$/, ""));
      onShareChange({ shareToken: payload.share.token, shareCreatedAt: payload.share.createdAt });
    } catch (networkError) {
      console.error("[share] create failed", networkError);
      setError("Network error — check your connection and try again.");
    } finally {
      setBusy(null);
    }
  }

  async function handleRevoke() {
    if (busy) return;
    setBusy("revoke");
    setError(null);
    try {
      const response = await authedFetch(`/api/trips/${encodeURIComponent(trip.id)}/share`, { method: "DELETE" });
      const payload = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;

      if (response.status === 401) {
        setError("Your session has expired. Close this dialog, sign in again, then retry.");
        return;
      }
      if (response.status !== 404 && (!response.ok || !payload?.ok)) {
        setError(payload?.error ?? "Could not revoke the share link right now. Please try again.");
        return;
      }
      setServerUrl(null);
      setConfirmingRevoke(false);
      setCopied(false);
      onShareChange({ shareToken: null, shareCreatedAt: null });
    } catch (networkError) {
      console.error("[share] revoke failed", networkError);
      setError("Network error — check your connection and try again.");
    } finally {
      setBusy(null);
    }
  }

  async function handleCopy() {
    if (!shareUrl) return;
    let ok = false;
    try {
      await navigator.clipboard.writeText(shareUrl);
      ok = true;
    } catch {
      // Clipboard API can be blocked (permissions / insecure context): fall back to selecting the input.
      const input = urlInputRef.current;
      if (input) {
        input.focus();
        input.select();
        try {
          ok = document.execCommand("copy");
        } catch {
          ok = false;
        }
      }
    }
    if (ok) {
      setCopied(true);
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 2500);
    } else {
      setError("Could not copy automatically. Select the link above and copy it manually.");
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent className="sm:max-w-lg" data-testid="share-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Link2 className="size-4" aria-hidden="true" />
            </span>
            Share this trip
          </DialogTitle>
          <DialogDescription>
            Create a private, read-only link anyone can open without signing in. Only one link exists per trip, and you
            can revoke it at any time.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          {!token ? (
            <div
              className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-border bg-muted/40 px-4 py-4"
              data-testid="share-empty-state"
            >
              <p className="text-sm leading-relaxed text-muted-foreground">
                No share link yet. When you create one, the link is long and random so it cannot be guessed.
              </p>
              <Button
                type="button"
                className="h-9 px-4"
                onClick={() => void handleCreate()}
                disabled={busy !== null}
                data-testid="share-create"
              >
                {busy === "create" ? (
                  <LoaderCircle className="animate-spin" aria-hidden="true" />
                ) : (
                  <Globe2 aria-hidden="true" />
                )}
                {busy === "create" ? "Creating link…" : "Create share link"}
              </Button>
            </div>
          ) : (
            <div
              className="flex flex-col gap-3 rounded-xl border border-border bg-muted/40 px-4 py-4"
              data-testid="share-active"
            >
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5 font-medium text-foreground" data-testid="share-active-status">
                  <span className="size-2 rounded-full bg-primary" aria-hidden="true" />
                  Link is active
                </span>
                {trip.shareCreatedAt ? <span>· created {formatTimestamp(trip.shareCreatedAt)}</span> : null}
              </p>

              <div className="flex flex-col gap-2 sm:flex-row">
                <label className="sr-only" htmlFor="share-url">
                  Share link
                </label>
                <Input
                  id="share-url"
                  ref={urlInputRef}
                  readOnly
                  value={shareUrl ?? ""}
                  onFocus={(event) => event.currentTarget.select()}
                  className="h-9 flex-1 bg-background font-mono text-xs"
                  data-testid="share-url"
                />
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9 flex-1 px-3 sm:flex-none"
                    onClick={() => void handleCopy()}
                    data-testid="share-copy"
                  >
                    {copied ? (
                      <Check className="text-primary" aria-hidden="true" />
                    ) : (
                      <Copy aria-hidden="true" />
                    )}
                    {copied ? "Copied!" : "Copy link"}
                  </Button>
                  <Button asChild variant="outline" className="h-9 flex-1 px-3 sm:flex-none">
                    <a
                      href={shareUrl ?? "#"}
                      target="_blank"
                      rel="noreferrer noopener"
                      data-testid="share-open"
                      aria-label="Open share link in a new tab"
                    >
                      <ExternalLink aria-hidden="true" /> Open
                    </a>
                  </Button>
                </div>
              </div>
              <p className="text-[11px] leading-relaxed text-muted-foreground" role="status" aria-live="polite">
                {copied ? "Link copied to your clipboard." : "Anyone with this link can view the plan. Share it only with people you trust."}
              </p>

              {!confirmingRevoke ? (
                <div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 px-2.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => setConfirmingRevoke(true)}
                    disabled={busy !== null}
                    data-testid="share-revoke"
                  >
                    <Trash2 aria-hidden="true" /> Revoke link
                  </Button>
                </div>
              ) : (
                <div
                  className="flex flex-col gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-3 text-xs leading-relaxed text-destructive"
                  data-testid="share-revoke-confirm-box"
                >
                  <p className="font-medium">
                    Revoke this link? Anyone using it will see “Trip not found” right away. If you later create a new
                    link it will be a different URL.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      className="h-8 px-3"
                      onClick={() => void handleRevoke()}
                      disabled={busy !== null}
                      data-testid="share-revoke-confirm"
                    >
                      {busy === "revoke" ? (
                        <LoaderCircle className="animate-spin" aria-hidden="true" />
                      ) : (
                        <Trash2 aria-hidden="true" />
                      )}
                      {busy === "revoke" ? "Revoking…" : "Yes, revoke link"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 px-3"
                      onClick={() => setConfirmingRevoke(false)}
                      disabled={busy !== null}
                      data-testid="share-revoke-cancel"
                    >
                      Keep link
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          <ul className="flex flex-col gap-1.5 rounded-xl border border-border bg-background/60 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
            <li className="flex items-start gap-2">
              <Globe2 className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
              <span>
                <span className="font-medium text-foreground">Shown on the link:</span> trip title and summary,
                destination, dates, day-by-day plan, map and estimated budget.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Lock className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
              <span>
                <span className="font-medium text-foreground">Never shown:</span> your account name or email, starting
                city, food notes, stay/transport preferences, booking details or the trip ID.
              </span>
            </li>
            <li className="px-5 text-[11px]">
              Visitors can only read the plan — they cannot edit it, regenerate days or request a booking through the
              link.
            </li>
          </ul>

          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs leading-relaxed text-destructive"
              data-testid="share-error"
            >
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" className="h-9 px-4" disabled={busy !== null} data-testid="share-close">
              Done
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
