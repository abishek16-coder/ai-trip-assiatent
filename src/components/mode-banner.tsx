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
        : `accounts & saved trips: in-memory mock (${status.dbMissing.join(", ")} not set)`,
    );
  }
  if (status.mockAI) {
    items.push(
      status.forcedMock
        ? "itinerary: sample data (MOCK_MODE=true)"
        : `itinerary: sample data (${status.aiMissing.join(", ")} not set)`,
    );
  }
  if (status.mockGeocode) {
    items.push(
      status.forcedMock
        ? "map pins & routes: illustrative mock (MOCK_MODE=true)"
        : "map pins & routes: illustrative mock (GOOGLE_PLACES_API_KEY not set)",
    );
  }
  if (status.mockWeather) {
    items.push("weather: sample data (MOCK_MODE=true)");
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
      className="border-b border-accent/40 bg-amber-soft text-foreground print:hidden"
    >
      <div className="container-page flex items-start gap-2.5 py-2 text-xs leading-relaxed">
        <FlaskConical className="mt-0.5 size-3.5 shrink-0 text-accent-foreground" aria-hidden="true" />
        <p>
          <span className="font-semibold">Demo mode active.</span>{" "}
          {items.join(" · ")}. Add the missing keys to{" "}
          <code className="rounded bg-background/60 px-1 font-mono text-[11px]">.env.local</code> (see{" "}
          <code className="rounded bg-background/60 px-1 font-mono text-[11px]">.env.example</code>) and restart to go
          live.
          {status.mockAuth ? " In-memory data resets when the server restarts." : ""}
        </p>
      </div>
    </div>
  );
}
