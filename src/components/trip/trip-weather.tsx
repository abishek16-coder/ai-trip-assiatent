import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudRainWind,
  CloudSnow,
  CloudSun,
  Droplets,
  Info,
  Sun,
  type LucideIcon,
} from "lucide-react";
import { parseIsoDate } from "@/lib/dates";
import { describeWeatherCode, type DayWeather, type TripWeather, type WeatherIcon } from "@/lib/weather";

const ICONS: Record<WeatherIcon, LucideIcon> = {
  clear: Sun,
  "partly-cloudy": CloudSun,
  cloudy: Cloud,
  fog: CloudFog,
  drizzle: CloudDrizzle,
  rain: CloudRain,
  snow: CloudSnow,
  shower: CloudRainWind,
  thunder: CloudLightning,
};

function WeatherGlyph({ icon }: { icon: WeatherIcon }) {
  const Icon = ICONS[icon];
  return <Icon className="size-5 text-primary" aria-hidden="true" />;
}

function dayLabel(date: string, index: number): string {
  if (!parseIsoDate(date)) return `Day ${index + 1}`;
  // Show weekday + short date while keeping the itinerary day number visible.
  const formatted = new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00.000Z`));
  return `Day ${index + 1} · ${formatted}`;
}

function DayRow({ day, index }: { day: DayWeather; index: number }) {
  // Trust the code for the icon label in case saved data and label drift apart.
  const { label } = describeWeatherCode(day.code);
  return (
    <li
      className="flex items-center gap-3 rounded-xl border border-border/70 bg-background/60 px-3 py-2"
      data-testid="trip-weather-day"
      data-date={day.date}
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted/60">
        <WeatherGlyph icon={day.icon} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-medium text-foreground">{dayLabel(day.date, index)}</span>
        <span className="block text-[11px] text-muted-foreground">{day.label || label}</span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block text-xs font-semibold tabular-nums text-foreground">
          {day.maxC}° <span className="font-normal text-muted-foreground">/ {day.minC}°C</span>
        </span>
        {typeof day.precipitationProbability === "number" ? (
          <span className="mt-0.5 inline-flex items-center gap-0.5 text-[11px] text-muted-foreground">
            <Droplets className="size-3" aria-hidden="true" />
            {day.precipitationProbability}% rain
          </span>
        ) : (
          <span className="mt-0.5 block text-[11px] text-muted-foreground">No rain signal</span>
        )}
      </span>
    </li>
  );
}

/**
 * Trip weather outlook card. Renders sample data in mock mode or the
 * Open-Meteo forecast estimate in live mode; both are clearly labelled.
 */
export function TripWeather({ weather }: { weather: TripWeather | null }) {
  if (!weather) return null;

  const isMock = weather.status === "ok" && weather.source === "mock";

  return (
    <section
      aria-label="Weather outlook"
      data-testid="trip-weather"
      data-weather-source={weather.status === "ok" ? weather.source : "unavailable"}
      className="rounded-2xl border border-border bg-card p-5 print:break-inside-avoid"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 font-heading text-lg font-semibold text-foreground">
          <CloudSun className="size-4 text-primary" aria-hidden="true" /> Weather outlook
        </h2>
        <span className="rounded-full border border-border bg-background/70 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          {weather.status === "unavailable" ? "Unavailable" : isMock ? "Sample · mock" : "Open-Meteo · estimate"}
        </span>
      </div>

      {weather.status === "unavailable" ? (
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground" data-testid="trip-weather-unavailable">
          {weather.message}
        </p>
      ) : (
        <>
          {isMock ? (
            <p
              className="mt-2 rounded-lg border border-dashed border-accent/70 bg-amber-soft/50 px-2.5 py-1.5 text-[11px] leading-relaxed text-foreground"
              data-testid="trip-weather-mock-note"
            >
              Demo weather: generated sample data, not a real forecast.
            </p>
          ) : null}
          <ul className="mt-3 flex flex-col gap-2">
            {weather.days.map((day, index) => (
              <DayRow key={day.date} day={day} index={index} />
            ))}
          </ul>
          <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            {weather.note}
          </p>
        </>
      )}
    </section>
  );
}
