import Link from "next/link";
import { MapPin } from "lucide-react";

export function Footer() {
  return (
    <footer className="border-t border-border/40 bg-muted/30 mt-auto">
      <div className="container mx-auto px-4 py-8">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2 font-bold">
            <MapPin className="h-4 w-4 text-primary" />
            <span>AI Wanderer</span>
          </Link>
          <p className="text-sm text-muted-foreground text-center">
            Plan smarter. Travel better. Powered by AI.
          </p>
          <p className="text-sm text-muted-foreground">
            &copy; 2026 AI Wanderer
          </p>
        </div>
      </div>
    </footer>
  );
}
