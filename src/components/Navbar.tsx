"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Menu, PlusCircle, SquarePen, Ticket, X } from "lucide-react";
import { PayanamLogo } from "@/components/payanam-logo";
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
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);

  const closeMenu = () => setMenuOpen(false);
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  // Escape closes the mobile menu and returns focus to the toggle that opened it.
  useEffect(() => {
    if (!menuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenuOpen(false);
      menuButtonRef.current?.focus();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [menuOpen]);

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
    <header className="sticky top-0 z-50 border-b border-border/80 bg-background/85 backdrop-blur-md print:hidden">
      <div className="container-page flex h-16 items-center justify-between gap-3">
        <Link
          href="/"
          className="group flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          aria-label="Payanam home"
        >
          <PayanamLogo className="size-9 transition-transform duration-300 group-hover:scale-105" />
          <span className="flex items-baseline gap-2 leading-none">
            <span className="font-heading text-[1.375rem] font-semibold tracking-[-0.02em]">Payanam</span>
            <span className="hidden text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground sm:inline">
              Unga payanam, engal plan
            </span>
          </span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
          <Button
            asChild
            variant="ghost"
            size="sm"
            className={`relative h-9 px-3 text-sm ${
              isActive("/plan") ? "bg-muted text-foreground" : "text-muted-foreground"
            }`}
          >
            <Link href="/plan" aria-current={isActive("/plan") ? "page" : undefined}>
              Plan a trip
              {isActive("/plan") ? (
                <span className="absolute inset-x-3 bottom-0.5 h-0.5 rounded-full bg-accent" aria-hidden="true" />
              ) : null}
            </Link>
          </Button>
          <Button
            asChild
            variant="ghost"
            size="sm"
            className={`relative h-9 px-3 text-sm ${
              isActive("/trips") ? "bg-muted text-foreground" : "text-muted-foreground"
            }`}
          >
            <Link href="/trips" aria-current={isActive("/trips") ? "page" : undefined}>
              My trips
              {isActive("/trips") ? (
                <span className="absolute inset-x-3 bottom-0.5 h-0.5 rounded-full bg-accent" aria-hidden="true" />
              ) : null}
            </Link>
          </Button>
        </nav>

        <div className="flex items-center gap-1">
          <ThemeToggle />
          {loading ? (
            <span className="skeleton h-9 w-24 rounded-lg" aria-hidden="true" />
          ) : user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="ml-1 flex size-9 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground ring-offset-2 ring-offset-background transition-transform duration-200 hover:scale-105 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
                  aria-label={`Account menu for ${user.name}`}
                  data-testid="user-menu"
                >
                  {initialsOf(user.name)}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64 border border-border bg-popover p-1.5 shadow-xl">
                <DropdownMenuLabel className="flex flex-col gap-0.5 px-2 py-1.5">
                  <span className="truncate font-heading text-base font-semibold">{user.name}</span>
                  <span className="truncate text-xs font-normal text-muted-foreground">{user.email}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem onSelect={() => router.push("/trips")} className="cursor-pointer rounded-md py-2">
                    <Ticket aria-hidden="true" /> My trips
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => router.push("/plan")} className="cursor-pointer rounded-md py-2">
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
                  className="cursor-pointer rounded-md py-2"
                  data-testid="sign-out"
                >
                  <LogOut aria-hidden="true" /> {signingOut ? "Signing out…" : "Sign out"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button asChild variant="outline" size="sm" className="ml-1 hidden h-9 px-4 sm:inline-flex">
              <Link href="/login">Sign in</Link>
            </Button>
          )}

          <Button
            ref={menuButtonRef}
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
        <nav
          id="mobile-nav"
          aria-label="Mobile"
          className="border-t border-border/80 bg-background px-4 pb-4 pt-2 md:hidden"
        >
          <div className="flex flex-col gap-0.5">
            <Link
              href="/plan"
              onClick={closeMenu}
              aria-current={isActive("/plan") ? "page" : undefined}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring ${
                isActive("/plan") ? "bg-muted text-foreground" : ""
              }`}
            >
              <SquarePen className="size-4" aria-hidden="true" /> Plan a trip
            </Link>
            <Link
              href="/trips"
              onClick={closeMenu}
              aria-current={isActive("/trips") ? "page" : undefined}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring ${
                isActive("/trips") ? "bg-muted text-foreground" : ""
              }`}
            >
              <Ticket className="size-4" aria-hidden="true" /> My trips
            </Link>
            {!loading && !user ? (
              <Link
                href="/login"
                onClick={closeMenu}
                className="mt-2 flex items-center justify-center rounded-lg bg-accent px-3 py-2.5 text-sm font-medium text-accent-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                Sign in
              </Link>
            ) : null}
            {user ? (
              <div className="mt-2 border-t border-border/80 pt-2">
                <p className="px-3 pb-1 text-xs text-muted-foreground">
                  Signed in as <span className="font-medium text-foreground">{user.email}</span>
                </p>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  disabled={signingOut}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-destructive outline-none hover:bg-destructive/10 focus-visible:ring-3 focus-visible:ring-ring"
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
