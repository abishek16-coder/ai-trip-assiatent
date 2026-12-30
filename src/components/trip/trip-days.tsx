import type { ReactNode } from "react";
import { Clock, Lightbulb, MapPinOff, Navigation, Ticket } from "lucide-react";
import { Reveal } from "@/components/motion/reveal";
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
    <div className="flex flex-col gap-6 sm:gap-8" data-testid={daysTestId}>
      {days.map((day, dayIndex) => {
        const isoDate = addDaysIso(startDate, dayIndex);
        const isRegenerating = regeneratingDay === day.day;
        const dimmed = regeneratingDay !== null && !isRegenerating;
        const isLast = dayIndex === days.length - 1;
        return (
          <Reveal key={day.day} index={Math.min(dayIndex, 6)}>
            <div className="relative grid grid-cols-[2.25rem_minmax(0,1fr)] gap-3 sm:grid-cols-[3.25rem_minmax(0,1fr)] sm:gap-5">
              {/* Timeline gutter */}
              <div className="relative flex flex-col items-center">
                <span
                  className="relative z-10 flex size-9 items-center justify-center rounded-full border border-accent/80 bg-primary font-heading text-base font-semibold text-primary-foreground shadow-[0_10px_22px_-12px_color-mix(in_oklab,var(--primary),black_50%)] sm:size-12 sm:text-xl"
                  aria-hidden="true"
                >
                  {day.day}
                </span>
                {!isLast ? (
                  <>
                    <span
                      className="absolute top-9 bottom-[-2rem] w-px bg-foreground/15 sm:top-12 sm:bottom-[-2rem]"
                      aria-hidden="true"
                    />
                    <span
                      className="timeline-segment absolute top-9 bottom-[-2rem] w-[2px] bg-accent sm:top-12 sm:bottom-[-2rem]"
                      aria-hidden="true"
                    />
                  </>
                ) : null}
              </div>

              <Card
                id={`day-${day.day}`}
                className={`scroll-mt-24 gap-0 overflow-hidden rounded-2xl border border-border/80 break-inside-avoid py-0 transition-opacity duration-300 ${
                  dimmed ? "opacity-50" : ""
                } ${isRegenerating ? "animate-pulse" : ""}`}
                data-testid={`day-card-${day.day}`}
              >
                <div className="flex flex-col gap-4 border-b border-border/70 bg-card px-4 py-5 sm:px-6">
                  <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
                    <div className="min-w-0">
                      <p className="eyebrow text-muted-foreground">
                        Day {day.day} · {formatDayDate(isoDate)}
                      </p>
                      <h3 className="type-h4 mt-1.5 text-balance text-foreground">{day.title}</h3>
                    </div>
                    {renderDayAction ? <div className="shrink-0">{renderDayAction(day)}</div> : null}
                  </div>
                  <p className="max-w-[65ch] text-sm leading-relaxed text-muted-foreground">{day.summary}</p>
                  {approxByDay.get(day.day) ? (
                    <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
                      <MapPinOff className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
                      Map pins for this day are placed at illustrative offsets around the destination, not exact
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
                        className="px-4 py-5 transition-colors hover:bg-muted/25 sm:px-6"
                        data-testid={`activity-${day.day}-${activityIndex}`}
                      >
                        <div className="flex flex-col gap-3">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1 font-mono text-[11px] font-medium tabular-nums text-foreground">
                              <Clock className="size-3 text-primary" aria-hidden="true" />
                              {activity.time}
                            </span>
                            <h4 className="min-w-0 flex-1 text-[1.0625rem] font-semibold leading-snug text-foreground">
                              {activity.name}
                            </h4>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="outline" className="font-normal">
                              {activity.duration}
                            </Badge>
                            <Badge
                              variant={activity.estimatedCost > 0 ? "default" : "secondary"}
                              className="gap-1 font-medium"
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

                          <p className="max-w-[65ch] text-sm leading-relaxed text-foreground/90">
                            {activity.description}
                          </p>

                          <div className="grid gap-2.5 rounded-xl border border-border/70 bg-muted/30 px-3.5 py-3 text-xs leading-relaxed sm:grid-cols-2">
                            <p className="flex items-start gap-2 text-muted-foreground">
                              <Navigation className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
                              <span>
                                <span className="font-medium text-foreground">Getting there: </span>
                                {activity.travelMethod}
                              </span>
                            </p>
                            <p className="flex items-start gap-2 text-muted-foreground">
                              <Lightbulb className="mt-0.5 size-3.5 shrink-0 text-accent" aria-hidden="true" />
                              <span>
                                <span className="font-medium text-foreground">Tip: </span>
                                {activity.tip}
                              </span>
                            </p>
                          </div>

                          {skipped ? (
                            <p className="text-xs leading-relaxed text-muted-foreground">
                              This stop could not be located by the map search, so it is left off the map. You can still
                              visit it using the description above.
                            </p>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </Card>
            </div>
          </Reveal>
        );
      })}
    </div>
  );
}
