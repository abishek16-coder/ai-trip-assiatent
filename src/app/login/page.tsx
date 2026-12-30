"use client";

import { Suspense, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Compass, KeyRound, LoaderCircle, Mail, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getAuthErrorMessage, useAuth } from "@/context/auth-context";
import { safeNextPath } from "@/lib/utils";

type Mode = "signin" | "signup" | "reset";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.5 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.09 3.57-5.17 3.57-8.81Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.93-2.92l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.29v3.1A12 12 0 0 0 12 24Z"
      />
      <path fill="#FBBC05" d="M5.29 14.28a7.2 7.2 0 0 1 0-4.56v-3.1H1.29a12 12 0 0 0 0 10.76l4-3.1Z" />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.43-3.43C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.62l4 3.1C6.23 6.88 8.88 4.77 12 4.77Z"
      />
    </svg>
  );
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = safeNextPath(searchParams.get("next"));
  const { user, loading, mockAuth, signInWithGoogle, signInWithEmail, signUpWithEmail, resetPassword } = useAuth();

  const initialMode: Mode = (() => {
    const value = searchParams.get("mode");
    if (value === "signup" || value === "reset") return value;
    return "signin";
  })();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"google" | "email" | "reset" | null>(null);
  const [error, setError] = useState<string | null>(() =>
    searchParams.get("error") ? "Sign-in could not be completed. Please try again." : null,
  );
  const [notice, setNotice] = useState<string | null>(null);

  // Once signed in (either just now or already), leave the login page.
  useEffect(() => {
    if (!loading && user) {
      router.replace(nextPath);
    }
  }, [loading, user, nextPath, router]);

  const heading = useMemo(() => {
    if (mode === "signup") return { title: "Create your account", description: "Save itineraries, share them and send booking requests." };
    if (mode === "reset") return { title: "Reset your password", description: "We will email you a secure link to choose a new password." };
    return { title: "Welcome back", description: "Sign in to see your saved trips and plan a new one." };
  }, [mode]);

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setNotice(null);
    // Keep the URL shareable/back-navigable without a server round-trip.
    try {
      const url = new URL(window.location.href);
      if (next === "signin") url.searchParams.delete("mode");
      else url.searchParams.set("mode", next);
      url.searchParams.delete("error");
      window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    } catch {
      // History can be restricted in embedded views; switching still works in memory.
    }
  }

  async function handleGoogle() {
    setError(null);
    setNotice(null);
    setBusy("google");
    try {
      await signInWithGoogle(nextPath);
      // Live mode redirects to Google; mock mode sets the user and the effect above redirects.
    } catch (err) {
      setError(getAuthErrorMessage(err));
      setBusy(null);
    }
  }

  async function handleEmailSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError("Enter your email address.");
      return;
    }

    if (mode === "reset") {
      setBusy("reset");
      try {
        await resetPassword(cleanEmail);
        setNotice(
          mockAuth
            ? "Demo mode: no email is actually sent. In live mode a password reset link is emailed to you."
            : "If an account exists for that email, a password reset link is on its way. Check your spam folder too.",
        );
      } catch (err) {
        setError(getAuthErrorMessage(err));
      } finally {
        setBusy(null);
      }
      return;
    }

    if (!password) {
      setError("Enter your password.");
      return;
    }
    if (mode === "signup" && password.length < 6) {
      setError("Password should be at least 6 characters.");
      return;
    }
    if (mode === "signup" && name.trim().length < 2) {
      setError("Enter your name so we know what to call you.");
      return;
    }

    setBusy("email");
    try {
      if (mode === "signup") {
        await signUpWithEmail(name.trim(), cleanEmail, password);
      } else {
        await signInWithEmail(cleanEmail, password);
      }
    } catch (err) {
      setError(getAuthErrorMessage(err));
      setBusy(null);
    }
  }

  const anyBusy = busy !== null;

  return (
    <div className="relative mx-auto flex w-full max-w-md flex-col gap-5 px-4 py-10 sm:py-16">
      <div className="atlas-grid pointer-events-none absolute inset-x-0 top-0 -z-10 h-[420px] opacity-40" aria-hidden="true" />
      <Button asChild variant="ghost" size="sm" className="w-fit -ml-2 h-8 px-2 text-muted-foreground">
        <Link href="/">
          <ArrowLeft aria-hidden="true" /> Back to home
        </Link>
      </Button>

      <Card className="paper-shadow gap-0 overflow-visible rounded-2xl border border-border py-0">
        <CardHeader className="gap-1.5 px-6 pt-7 text-center sm:px-8">
          <span className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground ring-4 ring-accent/25">
            <Compass className="size-5" aria-hidden="true" />
          </span>
          <CardTitle className="type-h4">{heading.title}</CardTitle>
          <CardDescription className="leading-relaxed">{heading.description}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 px-6 pb-7 pt-5 sm:px-8 sm:pb-8">
          {mockAuth ? (
            <div
              className="rounded-xl border border-dashed border-accent/70 bg-amber-soft/50 px-4 py-3 text-xs leading-relaxed text-foreground"
              data-testid="mock-auth-notice"
            >
              <p className="flex items-center gap-1.5 font-semibold">
                <Sparkles className="size-3.5 text-primary" aria-hidden="true" /> Demo accounts (mock mode)
              </p>
              <p className="mt-1 text-muted-foreground">
                Accounts are running in demo mode, so sign-in is simulated. Enter any email and password (or use the
                demo button below) — nothing is sent anywhere and no real account is created.
              </p>
            </div>
          ) : null}

          <Button
            type="button"
            variant="outline"
            className="h-11 w-full gap-2.5 text-sm font-medium"
            onClick={() => void handleGoogle()}
            disabled={anyBusy}
            data-testid="google-signin"
          >
            {busy === "google" ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <GoogleIcon />}
            {mockAuth ? "Continue with demo traveller" : "Continue with Google"}
          </Button>

          <div className="flex items-center gap-3 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            <span className="h-px flex-1 bg-border" aria-hidden="true" />
            or use email
            <span className="h-px flex-1 bg-border" aria-hidden="true" />
          </div>

          <form onSubmit={(event) => void handleEmailSubmit(event)} className="flex flex-col gap-4" noValidate>
            {mode === "signup" ? (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="auth-name">Your name</Label>
                <Input
                  id="auth-name"
                  name="name"
                  autoComplete="name"
                  placeholder="Asha Patel"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  disabled={anyBusy}
                  className="h-10 text-sm"
                  data-testid="auth-name"
                />
              </div>
            ) : null}

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="auth-email">Email</Label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  id="auth-email"
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  disabled={anyBusy}
                  className="h-10 pl-9 text-sm"
                  required
                  data-testid="auth-email"
                />
              </div>
            </div>

            {mode !== "reset" ? (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="auth-password">Password</Label>
                  {mode === "signin" ? (
                    <button
                      type="button"
                      onClick={() => switchMode("reset")}
                      className="text-xs font-medium text-primary underline-offset-4 hover:underline"
                      disabled={anyBusy}
                    >
                      Forgot password?
                    </button>
                  ) : null}
                </div>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                  <Input
                    id="auth-password"
                    name="password"
                    type="password"
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    placeholder={mode === "signup" ? "At least 6 characters" : "Your password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    disabled={anyBusy}
                    className="h-10 pl-9 text-sm"
                    required
                    data-testid="auth-password"
                  />
                </div>
              </div>
            ) : null}

            {error ? (
              <p
                role="alert"
                className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                data-testid="auth-error"
              >
                {error}
              </p>
            ) : null}
            {notice ? (
              <p
                role="status"
                className="rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm text-foreground"
                data-testid="auth-notice"
              >
                {notice}
              </p>
            ) : null}

            <Button type="submit" className="h-12 w-full text-base" disabled={anyBusy} data-testid="email-submit">
              {busy === "email" || busy === "reset" ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : null}
              {mode === "signup" ? "Create account" : mode === "reset" ? "Send reset link" : "Sign in with email"}
            </Button>
          </form>

          <div className="flex flex-col items-center gap-1.5 text-center text-sm text-muted-foreground">
            {mode === "signin" ? (
              <p>
                New to Payanam?{" "}
                <button type="button" className="font-medium text-primary underline-offset-4 hover:underline" onClick={() => switchMode("signup")}>
                  Create an account
                </button>
              </p>
            ) : (
              <p>
                {mode === "signup" ? "Already have an account?" : "Remembered your password?"}{" "}
                <button type="button" className="font-medium text-primary underline-offset-4 hover:underline" onClick={() => switchMode("signin")}>
                  Back to sign in
                </button>
              </p>
            )}
          </div>

          <p className="text-center text-xs leading-relaxed text-muted-foreground">
            By continuing you agree to plan responsibly: prices and timings in itineraries are estimates, and nothing is
            booked or paid for through Payanam.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex w-full max-w-md items-center justify-center px-4 py-24 text-muted-foreground">
          <LoaderCircle className="mr-2 size-5 animate-spin" aria-hidden="true" /> Loading sign in…
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
