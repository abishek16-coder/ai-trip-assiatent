import type { ReactNode } from "react";
import { Clock, Lightbulb, MapPinOff, Navigation, Ticket } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { addDaysIso, formatDayDate } from "@/lib/dates";
import type { Place, SkippedPlace, TripDay } from "@/lib/schemas";
import { formatInr } from "@/lib/utils";

/**
 * Read-only day-by-day itinerary list, shared by the owner's trip page and the
 * public share page. Actions (like "regenerate day") are injected by the owner.
 */
export function TripDays({
  days,
  startDate,
  places,
  skippedPlaces,
  renderDayAction,
  regeneratingDay = null,
  daysTestId = "trip-days",
}: {
  days: TripDay[];
  startDate: string;
  places?: Place[];
  skippedPlaces?: SkippedPlace[];
  renderDayAction?: (day: TripDay) => ReactNode;
  regeneratingDay?: number | null;
  daysTestId?: string;
}) {
  const skippedKeys = new Set((skippedPlaces ?? []).map((place) => `${place.day}:${place.activityIndex}`));
  const approxByDay = new Map<number, boolean>();
  for (const place of places ?? []) {
    if (place.approximate) approxByDay.set(place.day, true);
  }

  return (
    <div className="flex flex-col gap-6" data-testid={daysTestId}>
      {days.map((day, dayIndex) => {
        const isoDate = addDaysIso(startDate, dayIndex);
        const isRegenerating = regeneratingDay === day.day;
        const dimmed = regeneratingDay !== null && !isRegenerating;
        return (
          <Card
            key={day.day}
            id={`day-${day.day}`}
            className={`scroll-mt-24 rounded-2xl border border-border/80 break-inside-avoid transition-opacity ${
              dimmed ? "opacity-50" : ""
            } ${isRegenerating ? "animate-pulse" : ""}`}
            data-testid={`day-card-${day.day}`}
          >
            <div className="flex flex-col gap-4 border-b border-border/70 px-5 py-4 sm:px-6">
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
                <div className="flex items-start gap-3.5">
                  <span
                    className="flex size-12 shrink-0 flex-col items-center justify-center rounded-xl bg-primary text-primary-foreground"
                    aria-hidden="true"
                  >
                    <span className="text-[9px] font-semibold uppercase tracking-widest opacity-80">Day</span>
                    <span className="font-heading text-lg font-semibold leading-none">{day.day}</span>
                  </span>
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      Day {day.day} · {formatDayDate(isoDate)}
                    </p>
                    <h3 className="mt-0.5 text-xl font-semibold leading-snug text-foreground">{day.title}</h3>
                  </div>
                </div>
                {renderDayAction ? <div className="shrink-0">{renderDayAction(day)}</div> : null}
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">{day.summary}</p>
              {approxByDay.get(day.day) ? (
                <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
                  <MapPinOff className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
                  Sample plan: map pins for this day are spread around {`the destination`} for illustration, not exact
                  addresses.
                </p>
              ) : null}
            </div>

            <ol className="divide-y divide-border/70">
              {day.activities.map((activity, activityIndex) => {
                const skipped = skippedKeys.has(`${day.day}:${activityIndex}`);
                return (
                  <li
                    key={`${day.day}-${activityIndex}-${activity.name}`}
                    className="px-5 py-4 sm:px-6"
                    data-testid={`activity-${day.day}-${activityIndex}`}
                  >
                    <div className="flex flex-col gap-2.5">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                        <span className="inline-flex items-center gap-1 rounded-md bg-secondary px-2 py-0.5 font-mono text-xs font-medium text-secondary-foreground">
                          <Clock className="size-3" aria-hidden="true" />
                          {activity.time}
                        </span>
                        <h4 className="min-w-0 flex-1 text-base font-semibold leading-snug text-foreground">
                          {activity.name}
                        </h4>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline" className="font-normal">
                          {activity.duration}
                        </Badge>
                        <Badge
                          variant={activity.estimatedCost > 0 ? "default" : "secondary"}
                          className={`gap-1 font-medium ${activity.estimatedCost > 0 ? "bg-primary/10 text-primary" : ""}`}
                          title="Estimated cost for all travellers combined"
                          data-testid={`activity-cost-${day.day}-${activityIndex}`}
                        >
                          <Ticket aria-hidden="true" />
                          {activity.estimatedCost > 0 ? `≈ ${formatInr(activity.estimatedCost)}` : "Free"}
                          {activity.estimatedCost > 0 ? (
                            <span className="font-normal opacity-80">· est. for group</span>
                          ) : null}
                        </Badge>
                        {skipped ? (
                          <Badge variant="outline" className="gap-1 border-dashed font-normal text-muted-foreground">
                            <MapPinOff aria-hidden="true" /> Not on map
                          </Badge>
                        ) : null}
                      </div>

                      <p className="text-sm leading-relaxed text-foreground/90">{activity.description}</p>

                      <div className="grid gap-2 text-xs leading-relaxed sm:grid-cols-2">
                        <p className="flex items-start gap-1.5 text-muted-foreground">
                          <Navigation className="mt-0.5 size-3.5 shrink-0 text-chart-1" aria-hidden="true" />
                          <span>
                            <span className="font-medium text-foreground">Getting there: </span>
                            {activity.travelMethod}
                          </span>
                        </p>
                        <p className="flex items-start gap-1.5 text-muted-foreground">
                          <Lightbulb className="mt-0.5 size-3.5 shrink-0 text-chart-2" aria-hidden="true" />
                          <span>
                            <span className="font-medium text-foreground">Tip: </span>
                            {activity.tip}
                          </span>
                        </p>
                      </div>

                      {skipped ? (
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          This stop could not be located on OpenStreetMap, so it is left off the map. You can still
                          visit it using the description above.
                        </p>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          </Card>
        );
      })}
    </div>
  );
}
