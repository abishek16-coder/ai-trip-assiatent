import { z } from "zod";
import { addDaysIso, parseIsoDate, toIsoDate } from "./dates";
import { getRuntimeConfig } from "./env";

/**
 * Weather outlook for a trip's dates.
 *
 * Live mode uses Open-Meteo (https://open-meteo.com), which is free for
 * non-commercial use and needs no API key. It only forecasts roughly 16 days
 * ahead, so trips further out report `status: "unavailable"` with a friendly
 * message. Mock mode (`MOCK_MODE=true`) returns deterministic sample weather
 * that is clearly labelled in the UI.
 */

export type WeatherIcon =
  | "clear"
  | "partly-cloudy"
  | "cloudy"
  | "fog"
  | "drizzle"
  | "rain"
  | "snow"
  | "shower"
  | "thunder";

const weatherIconSchema = z.enum(["clear", "partly-cloudy", "cloudy", "fog", "drizzle", "rain", "snow", "shower", "thunder"]);

export const dayWeatherSchema = z.object({
  date: z.string(),
  code: z.number().int(),
  label: z.string(),
  icon: weatherIconSchema,
  minC: z.number(),
  maxC: z.number(),
  precipitationProbability: z.number().nullable(),
});
export type DayWeather = z.infer<typeof dayWeatherSchema>;

export const tripWeatherSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("ok"),
    source: z.enum(["open-meteo", "mock"]),
    days: z.array(dayWeatherSchema),
    note: z.string(),
  }),
  z.object({
    status: z.literal("unavailable"),
    source: z.literal("open-meteo"),
    message: z.string(),
  }),
]);
export type TripWeather = z.infer<typeof tripWeatherSchema>;

/** WMO weather interpretation codes used by Open-Meteo. */
export function describeWeatherCode(code: number): { label: string; icon: WeatherIcon } {
  if (code === 0) return { label: "Clear sky", icon: "clear" };
  if (code === 1) return { label: "Mainly clear", icon: "clear" };
  if (code === 2) return { label: "Partly cloudy", icon: "partly-cloudy" };
  if (code === 3) return { label: "Overcast", icon: "cloudy" };
  if (code === 45 || code === 48) return { label: "Fog", icon: "fog" };
  if (code >= 51 && code <= 57) return { label: "Drizzle", icon: "drizzle" };
  if (code >= 61 && code <= 65) return { label: code >= 65 ? "Heavy rain" : "Rain", icon: "rain" };
  if (code === 66 || code === 67) return { label: "Freezing rain", icon: "rain" };
  if (code >= 71 && code <= 77) return { label: "Snow", icon: "snow" };
  if (code >= 80 && code <= 82) return { label: code === 82 ? "Heavy showers" : "Rain showers", icon: "shower" };
  if (code === 85 || code === 86) return { label: "Snow showers", icon: "snow" };
  if (code >= 95) return { label: code >= 99 ? "Severe thunderstorm" : "Thunderstorm", icon: "thunder" };
  return { label: "Mixed conditions", icon: "cloudy" };
}

const FORECAST_WINDOW_DAYS = 16;
const CACHE_TTL_MS = 30 * 60 * 1000;

type ForecastCacheEntry = { expiresAt: number; value: TripWeather };
const globalCache = globalThis as typeof globalThis & {
  __roamwiseWeatherCache?: Map<string, ForecastCacheEntry>;
};
function weatherCache(): Map<string, ForecastCacheEntry> {
  if (!globalCache.__roamwiseWeatherCache) globalCache.__roamwiseWeatherCache = new Map();
  return globalCache.__roamwiseWeatherCache;
}

/** For unit tests: clears the in-memory forecast cache. */
export function resetWeatherCacheForTests(): void {
  globalCache.__roamwiseWeatherCache?.clear();
}

function mockHash(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

const MOCK_CODES = [0, 1, 2, 3, 61, 80, 51, 45];

/** Deterministic, clearly-labelled sample weather for a destination + date. */
export function mockDayWeather(destination: string, date: string): DayWeather {
  const seed = mockHash(`${destination.trim().toLowerCase()}|${date}`);
  const code = MOCK_CODES[seed % MOCK_CODES.length];
  const { label, icon } = describeWeatherCode(code);
  const base = 19 + (mockHash(destination.trim().toLowerCase()) % 10);
  const swing = 4 + (seed % 5);
  const maxC = base + (seed % 6);
  const minC = maxC - swing;
  const rainy = code >= 51;
  const precipitationProbability = rainy ? 35 + (seed % 55) : seed % 3 === 0 ? 10 : null;
  return { date, code, label, icon, minC, maxC, precipitationProbability };
}

function mockTripWeather(destination: string, startDate: string, endDate: string): TripWeather {
  const days: DayWeather[] = [];
  const start = parseIsoDate(startDate);
  const end = parseIsoDate(endDate);
  if (!start || !end) {
    return { status: "ok", source: "mock", days, note: "Sample weather (demo data, not a real forecast)." };
  }
  for (let i = 0; i < 31; i += 1) {
    const date = addDaysIso(startDate, i);
    days.push(mockDayWeather(destination, date));
    if (date === endDate) break;
  }
  return { status: "ok", source: "mock", days, note: "Sample weather (demo data, not a real forecast)." };
}

type OpenMeteoGeocodeResponse = {
  results?: Array<{ latitude?: number; longitude?: number; name?: string }>;
};

type OpenMeteoForecastResponse = {
  daily?: {
    time?: string[];
    weather_code?: number[];
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
    precipitation_probability_max?: Array<number | null>;
  };
  error?: boolean;
  reason?: string;
};

async function geocodeDestination(destination: string, fetchImpl: typeof fetch): Promise<{ lat: number; lon: number } | null> {
  const candidates = new Set<string>();
  const trimmed = destination.trim();
  if (trimmed) {
    candidates.add(trimmed);
    const firstPart = trimmed.split(",")[0]?.trim();
    if (firstPart && firstPart !== trimmed) candidates.add(firstPart);
  }

  for (const name of candidates) {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1&language=en&format=json`;
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(8_000), cache: "no-store" });
    if (!response.ok) continue;
    const payload = (await response.json()) as OpenMeteoGeocodeResponse;
    const first = payload.results?.[0];
    if (first && typeof first.latitude === "number" && typeof first.longitude === "number") {
      return { lat: first.latitude, lon: first.longitude };
    }
  }
  return null;
}

async function fetchOpenMeteo(
  destination: string,
  startDate: string,
  endDate: string,
  fetchImpl: typeof fetch,
): Promise<TripWeather> {
  const start = parseIsoDate(startDate);
  const end = parseIsoDate(endDate);
  if (!start || !end || end.getTime() < start.getTime()) {
    return { status: "unavailable", source: "open-meteo", message: "Weather needs valid trip dates." };
  }

  const today = new Date();
  const todayIso = toIsoDate(today);
  const horizon = addDaysIso(todayIso, FORECAST_WINDOW_DAYS);
  if (endDate < todayIso) {
    return {
      status: "unavailable",
      source: "open-meteo",
      message: "These dates are in the past, so there is no forecast to show.",
    };
  }
  if (startDate > horizon) {
    return {
      status: "unavailable",
      source: "open-meteo",
      message: "Forecasts are only available about 16 days ahead. Check back closer to your trip for an outlook.",
    };
  }

  try {
    const location = await geocodeDestination(destination, fetchImpl);
    if (!location) {
      return {
        status: "unavailable",
        source: "open-meteo",
        message: "We could not find this destination in the weather service.",
      };
    }

    const params = new URLSearchParams({
      latitude: location.lat.toFixed(4),
      longitude: location.lon.toFixed(4),
      daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
      timezone: "auto",
      start_date: startDate,
      end_date: endDate,
    });
    const response = await fetchImpl(`https://api.open-meteo.com/v1/forecast?${params.toString()}`, {
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });
    const payload = (await response.json().catch(() => null)) as OpenMeteoForecastResponse | null;
    if (!response.ok || !payload || payload.error || !payload.daily?.time) {
      return {
        status: "unavailable",
        source: "open-meteo",
        message: "The weather service could not provide a forecast for these dates right now.",
      };
    }

    const daily = payload.daily;
    const times = daily.time ?? [];
    const days: DayWeather[] = [];
    for (let i = 0; i < times.length; i += 1) {
      const date = times[i];
      const code = daily.weather_code?.[i];
      const maxC = daily.temperature_2m_max?.[i];
      const minC = daily.temperature_2m_min?.[i];
      if (typeof date !== "string" || typeof code !== "number" || typeof maxC !== "number" || typeof minC !== "number") {
        continue;
      }
      const { label, icon } = describeWeatherCode(code);
      const precip = daily.precipitation_probability_max?.[i];
      days.push({
        date,
        code,
        label,
        icon,
        minC: Math.round(minC),
        maxC: Math.round(maxC),
        precipitationProbability: typeof precip === "number" ? Math.round(precip) : null,
      });
    }

    if (days.length === 0) {
      return {
        status: "unavailable",
        source: "open-meteo",
        message: "The weather service returned no forecast for these dates.",
      };
    }

    return {
      status: "ok",
      source: "open-meteo",
      days,
      note: "Forecast estimate from Open-Meteo (not a guarantee). Re-check before you pack.",
    };
  } catch (error) {
    console.warn("[weather] Open-Meteo request failed:", error instanceof Error ? error.message : error);
    return {
      status: "unavailable",
      source: "open-meteo",
      message: "Weather is unavailable right now. Please try again later.",
    };
  }
}

/**
 * Returns the weather outlook for a trip. Never throws: any failure becomes
 * `status: "unavailable"` so the trip page keeps working.
 */
export async function getTripWeather(
  destination: string,
  startDate: string,
  endDate: string,
  options: { fetchImpl?: typeof fetch } = {},
): Promise<TripWeather> {
  const config = getRuntimeConfig();
  if (config.weatherMode === "mock") {
    return mockTripWeather(destination, startDate, endDate);
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const cacheKey = `${destination.trim().toLowerCase()}|${startDate}|${endDate}`;
  const cache = weatherCache();
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const value = await fetchOpenMeteo(destination, startDate, endDate, fetchImpl);
  // Cache successful forecasts and "too far ahead" style answers; skip transient failures.
  if (value.status === "ok") {
    if (cache.size > 200) cache.clear();
    cache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, value });
  }
  return value;
}
