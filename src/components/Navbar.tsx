"use client";

import Link from "next/link";
import { Compass, Sparkles } from "lucide-react";

export function Navbar() {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/70 backdrop-blur-xl transition-all duration-300">
      <nav className="container mx-auto flex h-20 items-center justify-between px-6">
        <Link
          href="/"
          className="flex items-center gap-3 font-bold text-xl tracking-tight group"
        >
          <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-blue-500/25 transition-transform duration-300 group-hover:scale-105">
            <Compass className="h-5 w-5 animate-spin-slow" />
          </div>
          <span className="bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
            Local Explorer
          </span>
        </Link>

        <div className="flex items-center gap-4">
          <div className="hidden sm:flex items-center gap-2 text-sm text-muted-foreground bg-muted/50 px-4 py-2 rounded-full border border-border/50 shadow-inner">
            <Sparkles className="h-4 w-4 text-amber-500 animate-pulse" />
            <span>AI Powered Discovery</span>
          </div>
        </div>
      </nav>
    </header>
  );
}
