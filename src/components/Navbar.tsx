"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Compass, LogOut, Menu, PlusCircle, SquarePen, Ticket, X } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "TR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function Navbar() {
  const { user, loading, signOut } = useAuth();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const closeMenu = () => setMenuOpen(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
      setMenuOpen(false);
      router.push("/");
    } catch (error) {
      console.error("[navbar] sign out failed", error);
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <header className="sticky top-0 z-50 border-b border-border/70 bg-background/85 backdrop-blur-md print:hidden">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50" aria-label="Roamwise home">
          <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Compass className="size-5" aria-hidden="true" />
          </span>
          <span className="flex flex-col leading-none">
            <span className="font-heading text-xl font-semibold tracking-tight">Roamwise</span>
            <span className="text-[10px] font-medium uppercase tracking-[0.22em] text-muted-foreground">AI Trip Planner</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
          <Button asChild variant="ghost" size="sm" className="h-9 px-3 text-sm">
            <Link href="/plan">Plan a trip</Link>
          </Button>
          <Button asChild variant="ghost" size="sm" className="h-9 px-3 text-sm">
            <Link href="/trips">My trips</Link>
          </Button>
        </nav>

        <div className="flex items-center gap-1.5">
          <ThemeToggle />
          {loading ? (
            <span className="h-9 w-24 animate-pulse rounded-lg bg-muted" aria-hidden="true" />
          ) : user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex size-9 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground ring-offset-2 ring-offset-background transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  aria-label={`Account menu for ${user.name}`}
                  data-testid="user-menu"
                >
                  {initialsOf(user.name)}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel className="flex flex-col gap-0.5 py-1.5">
                  <span className="truncate text-sm font-semibold">{user.name}</span>
                  <span className="truncate text-xs font-normal text-muted-foreground">{user.email}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem onSelect={() => router.push("/trips")} className="cursor-pointer">
                    <Ticket aria-hidden="true" /> My trips
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => router.push("/plan")} className="cursor-pointer">
                    <PlusCircle aria-hidden="true" /> Plan a new trip
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  disabled={signingOut}
                  onSelect={(event) => {
                    event.preventDefault();
                    void handleSignOut();
                  }}
                  className="cursor-pointer"
                  data-testid="sign-out"
                >
                  <LogOut aria-hidden="true" /> {signingOut ? "Signing out…" : "Sign out"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button asChild size="sm" className="hidden h-9 px-4 sm:inline-flex">
              <Link href="/login">Sign in</Link>
            </Button>
          )}

          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-9 md:hidden"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          >
            {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </Button>
        </div>
      </div>

      {menuOpen ? (
        <nav id="mobile-nav" aria-label="Mobile" className="border-t border-border/70 bg-background px-4 pb-4 pt-2 md:hidden">
          <div className="flex flex-col gap-1">
            <Link href="/plan" onClick={closeMenu} className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-muted">
              <SquarePen className="size-4" aria-hidden="true" /> Plan a trip
            </Link>
            <Link href="/trips" onClick={closeMenu} className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-muted">
              <Ticket className="size-4" aria-hidden="true" /> My trips
            </Link>
            {!loading && !user ? (
              <Link href="/login" onClick={closeMenu} className="mt-1 flex items-center justify-center rounded-lg bg-primary px-3 py-2.5 text-sm font-medium text-primary-foreground">
                Sign in
              </Link>
            ) : null}
            {user ? (
              <div className="mt-2 border-t border-border/70 pt-2">
                <p className="px-3 pb-1 text-xs text-muted-foreground">
                  Signed in as <span className="font-medium text-foreground">{user.email}</span>
                </p>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  disabled={signingOut}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-destructive hover:bg-destructive/10"
                >
                  <LogOut className="size-4" aria-hidden="true" /> {signingOut ? "Signing out…" : "Sign out"}
                </button>
              </div>
            ) : null}
          </div>
        </nav>
      ) : null}
    </header>
  );
}
