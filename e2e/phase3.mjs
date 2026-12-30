// Phase 3 E2E: map with numbered pins per day, dashed straight lines, day filter, popups, regenerate updates pins.
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({ viewport: { width: 1360, height: 950 } });
const page = await context.newPage();
const errors = [];
const tileResponses = [];
page.on("response", (res) => {
  if (res.url().includes("tile.openstreetmap.org")) tileResponses.push(res.status());
});
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});
page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
page.on("requestfailed", (req) => {
  if (!req.url().includes("tile.openstreetmap.org")) errors.push(`requestfailed ${req.url()} ${req.failure()?.errorText}`);
});
const step = (name) => console.log(`- ${name}`);

async function signInAndGenerate() {
  await page.goto(`${BASE}/login?next=/plan`, { waitUntil: "networkidle" });
  await page.getByTestId("google-signin").click();
  await page.getByTestId("start-city").waitFor({ timeout: 15000 });
  await page.getByTestId("start-city").fill("Delhi");
  await page.getByTestId("destination").fill("Jaipur");
  await page.getByTestId("start-date").fill("2027-03-05");
  await page.getByTestId("end-date").fill("2027-03-08");
  await page.getByTestId("travellers").fill("2");
  await page.getByTestId("total-budget").fill("32000");
  await page.getByTestId("next-step").click();
  await page.getByTestId("travel-type-leisure").click();
  await page.getByTestId("interest-history").click();
  await page.getByTestId("interest-food").click();
  await page.getByTestId("next-step").click();
  await page.getByTestId("next-step").click();
  await page.getByTestId("generate-trip").click();
  await page.waitForURL(/\/trips\/[0-9a-f-]{20,}/, { timeout: 60000 });
  await page.getByTestId("trip-title").waitFor();
}

try {
  await signInAndGenerate();
  step("trip generated");

  // Map container + MapLibre GL initialised (WebGL canvas)
  await page.getByTestId("trip-map").waitFor({ timeout: 20000 });
  await page.locator(".maplibregl-map").waitFor({ timeout: 20000 });
  const canvas = page.locator(".maplibregl-map canvas.maplibregl-canvas");
  await canvas.waitFor({ timeout: 20000 });
  const canvasBox = await canvas.boundingBox();
  if (!canvasBox || canvasBox.width < 100 || canvasBox.height < 100) {
    throw new Error("MapLibre canvas should be visible: " + JSON.stringify(canvasBox));
  }
  step("MapLibre GL map mounted with a WebGL canvas");

  // Pins: 4 days x 4 activities
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="map-pin"]').length === 16, null, { timeout: 10000 });
  const pinCount = await page.locator('[data-testid="map-pin"]').count();
  console.log("  pins (all days):", pinCount);
  const firstPin = await page.locator('[data-testid="map-pin"]').first().innerText();
  if (firstPin !== "1") throw new Error("First pin should be numbered 1, got " + firstPin);
  step("16 numbered pins rendered");

  // One dashed straight line per day, drawn as GeoJSON layers on the MapLibre canvas.
  // The canvas itself is not DOM-inspectable, so the component mirrors each drawn
  // layer in an accessible summary list (data-line-kind / data-dashed).
  const lineItems = page.locator('[data-testid="map-line-summary"] [data-line-kind="straight"]');
  const lineCount = await lineItems.count();
  console.log("  straight line entries (all days):", lineCount);
  if (lineCount !== 4) throw new Error(`Expected 4 day lines, got ${lineCount}`);
  const dash = await lineItems.first().getAttribute("data-dashed");
  console.log("  polyline dashed:", dash);
  if (dash !== "true") throw new Error("Straight sequence lines should be dashed");
  const firstLineText = await lineItems.first().innerText();
  if (!/Day 1: dashed straight sequence line/i.test(firstLineText) || !/not actual roads/i.test(firstLineText)) {
    throw new Error("Line summary should describe dashed straight lines that are not actual roads: " + firstLineText);
  }
  step("4 dashed straight lines (one per day, drawn via MapLibre GeoJSON layers)");

  // Legend explicitly says lines are not actual roads
  const legend = await page.getByTestId("map-legend").innerText();
  if (!/not actual roads/i.test(legend)) throw new Error("Legend must say the lines are not actual roads");
  if (!/straight lines/i.test(legend)) throw new Error("Legend must explain lines are straight lines");
  if (!/illustrative offsets/i.test(legend)) throw new Error("Mock map should be labelled illustrative");
  step("legend labels lines as straight/not actual roads and pins as illustrative");

  // Raster OSM tiles requested by the MapLibre style actually load
  for (let waited = 0; waited < 25000 && !tileResponses.some((status) => status === 200); waited += 500) {
    await page.waitForTimeout(500);
  }
  const tilesLoaded = tileResponses.some((status) => status === 200);
  console.log(
    "  OSM tile responses:",
    tileResponses.length,
    "(status 200:",
    tileResponses.filter((s) => s === 200).length + ")",
    "| attribution:",
    await page.locator(".maplibregl-ctrl-attrib").innerText(),
  );
  if (!tilesLoaded) console.log("  WARNING: OSM tiles did not load (network?) — map still has pins");
  else step("OpenStreetMap tiles loaded");
  const attributionText = await page.locator(".maplibregl-ctrl-attrib").innerText();
  if (!/OpenStreetMap/i.test(attributionText)) throw new Error("Map should show OpenStreetMap attribution: " + attributionText);

  await page.screenshot({ path: "C:/Users/NCV/AppData/Local/Temp/opencode/trip-map-all.png", fullPage: true });

  // Open the popup for Day 1 stop 1 (pins can overlap visually, so trigger the marker element directly)
  await page.evaluate(() => {
    const pin = document.querySelector('[data-testid="map-pin"][data-day="1"][data-seq="1"]');
    pin?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window }));
  });
  const popup = page.locator(".maplibregl-popup-content");
  await popup.waitFor({ timeout: 10000 });
  const popupText = await popup.innerText();
  console.log("  popup:", popupText.replace(/\n+/g, " | ").slice(0, 170));
  if (!/Day 1 · stop 1/i.test(popupText)) throw new Error("Popup should show Day 1 · stop 1, got: " + popupText);
  if (!/not an exact address/i.test(popupText)) throw new Error("Mock popup should say pin is illustrative");
  // Close it again
  await page.locator(".maplibregl-popup-close-button").click();
  await popup.waitFor({ state: "detached", timeout: 5000 });
  step("marker popup shows stop details + illustrative note");

  // Day filter
  await page.getByTestId("map-day-filter-2").click();
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="map-pin"]').length === 4);
  const day2Pins = await page.locator('[data-testid="map-pin"]').evaluateAll((els) => els.map((el) => el.getAttribute("data-day")));
  if (!day2Pins.every((day) => day === "2")) throw new Error("Day 2 filter shows pins from other days: " + day2Pins);
  const day2Seqs = await page.locator('[data-testid="map-pin"]').evaluateAll((els) => els.map((el) => el.textContent));
  console.log("  day 2 filter pins:", day2Seqs.join(","));
  if (day2Seqs.join(",") !== "1,2,3,4") throw new Error("Pins should renumber 1..4 for a single day: " + day2Seqs);
  step("day filter shows only that day's 4 pins numbered 1..4");
  await page.screenshot({ path: "C:/Users/NCV/AppData/Local/Temp/opencode/trip-map-day2.png", fullPage: false });

  // Back to all days
  await page.getByTestId("map-day-filter-all").click();
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="map-pin"]').length === 16);
  step("all-days filter restores 16 pins");

  // Regenerate day 2 -> map pins for day 2 refreshed, other days untouched
  const day1PinsBefore = await page.locator('[data-testid="map-pin"][data-day="1"]').evaluateAll((els) => els.map((el) => el.textContent).join(","));
  const day2Before = await page.locator('[data-testid="map-pin"][data-day="2"]').count();
  await page.getByTestId("regenerate-day-2").click();
  await page.getByTestId("trip-notice").waitFor({ timeout: 30000 });
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="map-pin"]').length === 16, null, { timeout: 10000 });
  const day1PinsAfter = await page.locator('[data-testid="map-pin"][data-day="1"]').evaluateAll((els) => els.map((el) => el.textContent).join(","));
  const day2After = await page.locator('[data-testid="map-pin"][data-day="2"]').count();
  if (day1PinsBefore !== day1PinsAfter) throw new Error("Day 1 pins changed after regenerating day 2");
  if (day2Before !== 4 || day2After !== 4) throw new Error(`Day 2 pins expected 4 -> 4, got ${day2Before} -> ${day2After}`);
  const skippedNotice = await page.getByTestId("map-skipped-notice").count();
  if (skippedNotice > 0) throw new Error("Unexpected skipped-places notice: " + (await page.getByTestId("map-skipped-notice").innerText()));
  step("regenerating day 2 refreshed only that day's pins (still 16, nothing skipped)");

  // Mobile layout
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  console.log("  mobile horizontal overflow px:", overflow);
  if (overflow > 1) throw new Error("Horizontal overflow on mobile trip page: " + overflow);
  const mapBox = await page.locator(".maplibregl-map").boundingBox();
  console.log("  mobile map size:", mapBox);
  await page.getByTestId("trip-map-card").scrollIntoViewIfNeeded();
  await page.screenshot({ path: "C:/Users/NCV/AppData/Local/Temp/opencode/trip-map-mobile.png", fullPage: false });
  step("mobile layout has no horizontal overflow");

  const realErrors = errors.filter((text) => !/Failed to load resource/.test(text) || !/tile.openstreetmap/.test(text));
  console.log("console errors:", realErrors);
  if (realErrors.length) throw new Error("Console errors: " + realErrors.join(" | "));
  console.log("PHASE 3 E2E PASSED");
} catch (error) {
  console.error("PHASE 3 E2E FAILED:", error.message);
  await page.screenshot({ path: "C:/Users/NCV/AppData/Local/Temp/opencode/phase3-failure.png", fullPage: true }).catch(() => {});
  console.error("console errors so far:", errors);
  process.exitCode = 1;
} finally {
  await browser.close();
}
