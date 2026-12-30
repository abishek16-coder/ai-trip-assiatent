import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { addDaysIso, toIsoDate } from "../../src/lib/dates";
import {
  describeWeatherCode,
  getTripWeather,
  mockDayWeather,
  resetWeatherCacheForTests,
} from "../../src/lib/weather";
import { clearAppEnv, jsonResponse, queuedFetch, setEnv } from "./helpers";

function isoFromToday(offsetDays: number): string {
  return addDaysIso(toIsoDate(new Date()), offsetDays);
}

function forecastResponse(dates: string[]): Response {
  return jsonResponse({
    daily: {
      time: dates,
      weather_code: dates.map((_, i) => [0, 2, 61][i % 3]),
      temperature_2m_max: dates.map((_, i) => 26 + i),
      temperature_2m_min: dates.map((_, i) => 17 + i),
      precipitation_probability_max: dates.map((_, i) => (i === 2 ? 80 : null)),
    },
  });
}

describe("weather outlook", () => {
  beforeEach(() => {
    clearAppEnv();
    resetWeatherCacheForTests();
  });

  it("maps WMO weather codes to labels and icon keys", () => {
    assert.deepEqual(describeWeatherCode(0), { label: "Clear sky", icon: "clear" });
    assert.deepEqual(describeWeatherCode(1), { label: "Mainly clear", icon: "clear" });
    assert.equal(describeWeatherCode(2).icon, "partly-cloudy");
    assert.equal(describeWeatherCode(3).icon, "cloudy");
    assert.equal(describeWeatherCode(45).icon, "fog");
    assert.equal(describeWeatherCode(53).icon, "drizzle");
    assert.equal(describeWeatherCode(63).icon, "rain");
    assert.equal(describeWeatherCode(65).label, "Heavy rain");
    assert.equal(describeWeatherCode(73).icon, "snow");
    assert.equal(describeWeatherCode(81).icon, "shower");
    assert.equal(describeWeatherCode(95).icon, "thunder");
    assert.equal(describeWeatherCode(50).icon, "cloudy");
  });

  it("MOCK_MODE=true returns deterministic sample weather for each trip day without network", async () => {
    setEnv({ MOCK_MODE: "true" });
    const { fetchImpl, calls } = queuedFetch([]);
    const result = await getTripWeather("Munnar", "2027-01-10", "2027-01-13", { fetchImpl });
    assert.equal(calls.length, 0);
    assert.equal(result.status, "ok");
    if (result.status !== "ok") return;
    assert.equal(result.source, "mock");
    assert.equal(result.days.length, 4);
    assert.deepEqual(
      result.days.map((d) => d.date),
      ["2027-01-10", "2027-01-11", "2027-01-12", "2027-01-13"],
    );
    assert.match(result.note, /Sample weather/);
    assert.ok(result.days.every((d) => d.maxC > d.minC));
    assert.deepEqual(mockDayWeather("Munnar", "2027-01-10"), result.days[0]);
    // Repeat call is identical (deterministic).
    const again = await getTripWeather("Munnar", "2027-01-10", "2027-01-13", { fetchImpl });
    assert.deepEqual(again, result);
  });

  it("live Open-Meteo: geocodes the destination then maps daily forecast values", async () => {
    const start = isoFromToday(2);
    const dates = [start, addDaysIso(start, 1), addDaysIso(start, 2)];
    const end = dates[2];
    const { fetchImpl, calls } = queuedFetch([
      jsonResponse({ results: [{ latitude: 10.09, longitude: 77.06, name: "Munnar" }] }),
      forecastResponse(dates),
    ]);

    const result = await getTripWeather("Munnar", start, end, { fetchImpl });
    assert.equal(result.status, "ok");
    if (result.status !== "ok") return;
    assert.equal(result.source, "open-meteo");
    assert.match(result.note, /Open-Meteo/);
    assert.equal(result.days.length, 3);
    assert.deepEqual(result.days[0], {
      date: dates[0],
      code: 0,
      label: "Clear sky",
      icon: "clear",
      minC: 17,
      maxC: 26,
      precipitationProbability: null,
    });
    assert.equal(result.days[1].code, 2);
    assert.equal(result.days[1].icon, "partly-cloudy");
    assert.equal(result.days[2].icon, "rain");
    assert.equal(result.days[2].precipitationProbability, 80);

    assert.equal(calls.length, 2);
    const geoUrl = new URL(calls[0].url);
    assert.equal(geoUrl.origin + geoUrl.pathname, "https://geocoding-api.open-meteo.com/v1/search");
    assert.equal(geoUrl.searchParams.get("name"), "Munnar");
    const forecastUrl = new URL(calls[1].url);
    assert.equal(forecastUrl.origin + forecastUrl.pathname, "https://api.open-meteo.com/v1/forecast");
    assert.equal(forecastUrl.searchParams.get("latitude"), "10.0900");
    assert.equal(forecastUrl.searchParams.get("longitude"), "77.0600");
    assert.equal(forecastUrl.searchParams.get("start_date"), start);
    assert.equal(forecastUrl.searchParams.get("end_date"), end);
    assert.equal(
      forecastUrl.searchParams.get("daily"),
      "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    );
  });

  it("retries geocoding with the part before the first comma when the full name has no match", async () => {
    const start = isoFromToday(1);
    const { fetchImpl, calls } = queuedFetch([
      jsonResponse({ results: [] }),
      jsonResponse({ results: [{ latitude: 15.3, longitude: 74.12 }] }),
      forecastResponse([start]),
    ]);
    const result = await getTripWeather("Goa, India", start, start, { fetchImpl });
    assert.equal(result.status, "ok");
    assert.equal(calls.length, 3);
    assert.equal(new URL(calls[0].url).searchParams.get("name"), "Goa, India");
    assert.equal(new URL(calls[1].url).searchParams.get("name"), "Goa");
  });

  it("caches a successful forecast for identical destination + dates", async () => {
    const start = isoFromToday(1);
    const end = addDaysIso(start, 1);
    const { fetchImpl, calls } = queuedFetch([
      jsonResponse({ results: [{ latitude: 10.09, longitude: 77.06 }] }),
      forecastResponse([start, end]),
    ]);
    const first = await getTripWeather("Munnar", start, end, { fetchImpl });
    const second = await getTripWeather("munnar", start, end, { fetchImpl });
    assert.equal(first.status, "ok");
    assert.deepEqual(second, first);
    assert.equal(calls.length, 2, "second call should be served from cache");
  });

  it("reports unavailable (without fetching) for dates in the past or far beyond the 16-day window", async () => {
    const { fetchImpl, calls } = queuedFetch([]);
    const past = await getTripWeather("Munnar", isoFromToday(-5), isoFromToday(-3), { fetchImpl });
    assert.equal(past.status, "unavailable");
    if (past.status === "unavailable") assert.match(past.message, /past/i);

    const farStart = isoFromToday(40);
    const far = await getTripWeather("Munnar", farStart, addDaysIso(farStart, 3), { fetchImpl });
    assert.equal(far.status, "unavailable");
    if (far.status === "unavailable") assert.match(far.message, /16 days/);

    const bad = await getTripWeather("Munnar", "not-a-date", "2027-01-12", { fetchImpl });
    assert.equal(bad.status, "unavailable");
    assert.equal(calls.length, 0);
  });

  it("degrades to unavailable when geocoding or forecast fails, never throws", async () => {
    const start = isoFromToday(2);
    const end = addDaysIso(start, 1);

    const noGeo = queuedFetch([
      jsonResponse({ results: [] }),
      jsonResponse({ results: [] }),
      jsonResponse({ results: [] }),
      jsonResponse({ results: [] }),
    ]);
    const r1 = await getTripWeather("Atlantis", start, end, { fetchImpl: noGeo.fetchImpl });
    assert.equal(r1.status, "unavailable");
    if (r1.status === "unavailable") assert.match(r1.message, /could not find/i);

    const badForecast = queuedFetch([
      jsonResponse({ results: [{ latitude: 10, longitude: 77 }] }),
      jsonResponse({ error: true, reason: "Parameter 'start_date' is out of allowed range" }, 400),
    ]);
    const r2 = await getTripWeather("Munnar", start, end, { fetchImpl: badForecast.fetchImpl });
    assert.equal(r2.status, "unavailable");

    const networkDown = queuedFetch([new Error("ECONNRESET")]);
    const r3 = await getTripWeather("Munnar", start, end, { fetchImpl: networkDown.fetchImpl });
    assert.equal(r3.status, "unavailable");
    if (r3.status === "unavailable") assert.match(r3.message, /unavailable right now/i);

    const emptyDaily = queuedFetch([
      jsonResponse({ results: [{ latitude: 10, longitude: 77 }] }),
      jsonResponse({ daily: { time: [], weather_code: [], temperature_2m_max: [], temperature_2m_min: [] } }),
    ]);
    const r4 = await getTripWeather("Munnar", start, end, { fetchImpl: emptyDaily.fetchImpl });
    assert.equal(r4.status, "unavailable");
  });
});
