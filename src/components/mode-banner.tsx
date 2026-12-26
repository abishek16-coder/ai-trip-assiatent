import { FlaskConical } from "lucide-react";
import type { RuntimeStatus } from "@/lib/env";

/**
 * Always-visible label when any integration is running on its no-keys mock.
 * Rendered on the server from the current runtime configuration.
 */
export function ModeBanner({ status }: { status: RuntimeStatus }) {
  const items: string[] = [];

  if (status.mockAuth) {
    items.push(
      status.forcedMock
        ? "accounts & saved trips: in-memory mock (MOCK_MODE=true)"
        : "accounts & saved trips: in-memory mock (Firebase env not set)",
    );
  }
  if (status.mockAI) {
    items.push(
      status.forcedMock
        ? "itinerary: sample data (MOCK_MODE=true)"
        : `itinerary: sample data (${status.aiMissing.join(", ")} not set)`,
    );
  }
  if (status.mockEmail) {
    items.push(
      status.forcedMock
        ? "booking email: written to server logs (MOCK_MODE=true)"
        : `booking email: written to server logs (${status.emailMissing.join(", ")} not set)`,
    );
  }

  if (items.length === 0) return null;

  return (
    <div
      role="status"
      data-testid="mode-banner"
      className="border-b border-amber-600/25 bg-amber-500/10 text-amber-950 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-100 print:hidden"
    >
      <div className="mx-auto flex w-full max-w-6xl items-start gap-2.5 px-4 py-2 text-xs leading-relaxed sm:px-6">
        <FlaskConical className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        <p>
          <span className="font-semibold">Demo mode active.</span>{" "}
          {items.join(" · ")}. Add the missing keys to `.env.local` (see `.env.example`) and restart to go live.
          {status.mockAuth ? " In-memory data resets when the server restarts." : ""}
        </p>
      </div>
    </div>
  );
}
