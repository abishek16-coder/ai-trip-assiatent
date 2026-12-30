"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, Compass, KeyRound, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getAuthErrorMessage, useAuth } from "@/context/auth-context";

/**
 * Password-recovery landing page. The reset email link sends the browser to
 * /auth/callback?next=/reset-password, which exchanges the one-time code for a
 * recovery session before rendering this page.
 */
export default function ResetPasswordPage() {
  const router = useRouter();
  const { user, loading, mockAuth, updatePassword } = useAuth();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (password.length < 6) {
      setError("Password should be at least 6 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Both passwords need to match.");
      return;
    }
    setBusy(true);
    try {
      await updatePassword(password);
      setDone(true);
      router.refresh();
    } catch (err) {
      setError(getAuthErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative mx-auto flex w-full max-w-md flex-col gap-5 px-4 py-10 sm:py-16">
      <div className="atlas-grid pointer-events-none absolute inset-x-0 top-0 -z-10 h-[420px] opacity-40" aria-hidden="true" />
      <Button asChild variant="ghost" size="sm" className="w-fit -ml-2 h-8 px-2 text-muted-foreground">
        <Link href="/login">
          <ArrowLeft aria-hidden="true" /> Back to sign in
        </Link>
      </Button>

      <Card className="paper-shadow gap-0 overflow-visible rounded-2xl border border-border py-0">
        <CardHeader className="gap-1.5 px-6 pt-7 text-center sm:px-8">
          <span className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground ring-4 ring-accent/25">
            <Compass className="size-5" aria-hidden="true" />
          </span>
          <CardTitle className="type-h4">Choose a new password</CardTitle>
          <CardDescription className="leading-relaxed">Enter a new password for your Payanam account.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 px-6 pb-7 pt-5 sm:px-8 sm:pb-8">
          {loading ? (
            <p className="flex items-center justify-center gap-2 py-4 text-sm text-muted-foreground" role="status">
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> Checking your reset link…
            </p>
          ) : done ? (
            <div className="flex flex-col gap-4 text-center" data-testid="reset-password-done">
              <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                <CheckCircle2 className="size-6" aria-hidden="true" />
              </span>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {mockAuth
                  ? "Demo mode: no real password was changed — sign in again with any password."
                  : "Your password has been updated. You can continue to your saved trips."}
              </p>
              <Button asChild className="h-11 w-full text-sm">
                <Link href={mockAuth ? "/login" : "/trips"}>{mockAuth ? "Back to sign in" : "Go to my trips"}</Link>
              </Button>
            </div>
          ) : !user && !mockAuth ? (
            <div className="flex flex-col gap-4 text-center" data-testid="reset-password-invalid">
              <p className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-3 text-sm text-destructive" role="alert">
                This password reset link is invalid or has expired. Request a new one from the sign-in page.
              </p>
              <Button asChild className="h-11 w-full text-sm">
                <Link href="/login?mode=reset">Request a new reset link</Link>
              </Button>
            </div>
          ) : (
            <form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-4" noValidate>
              {mockAuth ? (
                <p className="rounded-xl border border-dashed border-accent/70 bg-amber-soft/50 px-3.5 py-3 text-xs leading-relaxed">
                  <span className="font-semibold">Demo mode.</span> Accounts are not configured, so no real password is
                  stored or changed here.
                </p>
              ) : null}
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="reset-password">New password</Label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                  <Input
                    id="reset-password"
                    name="new-password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="At least 6 characters"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    disabled={busy}
                    className="h-10 pl-9 text-sm"
                    required
                    data-testid="reset-password"
                  />
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="reset-password-confirm">Confirm new password</Label>
                <Input
                  id="reset-password-confirm"
                  name="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Type it again"
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  disabled={busy}
                  className="h-10 text-sm"
                  required
                  data-testid="reset-password-confirm"
                />
              </div>
              {error ? (
                <p
                  role="alert"
                  className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                  data-testid="reset-password-error"
                >
                  {error}
                </p>
              ) : null}
              <Button type="submit" className="h-11 w-full text-sm" disabled={busy} data-testid="reset-password-submit">
                {busy ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : null}
                {busy ? "Saving…" : "Update password"}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
