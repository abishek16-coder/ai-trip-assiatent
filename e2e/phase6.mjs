// Phase 6 audit: demo banner, loading/error/empty states, dark mode, print/PDF
// styles (owner trip + public share), and mobile overflow across every page.
// Run against a server started with MOCK_MODE=true (no real keys, no real emails).
import { chromium } from "@playwright/test";
import { statSync } from "node:fs";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOTS = "C:/Users/NCV/AppData/Local/Temp/opencode";
const browser = await chromium.launch({ channel: "chrome" });
const step = (name) => console.log(`- ${name}`);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function checkOverflow(pg, label) {
  await pg.waitForTimeout(500);
  const info = await pg.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    width: document.documentElement.scrollWidth,
    viewport: window.innerWidth,
  }));
  console.log(`  ${label}: overflow=${info.overflow}px (${info.width}/${info.viewport})`);
  if (info.overflow > 1) throw new Error(`${label} has horizontal overflow: ${JSON.stringify(info)}`);
}

const context = await browser.newContext({ viewport: { width: 1360, height: 950 } });
const page = await context.newPage();
const errors = [];
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});
page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));

try {
  // ---------------------------------------------------------------- Landing
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  const banner = await page.getByTestId("mode-banner").innerText();
  if (!banner.includes("Demo mode active") || !banner.includes("MOCK_MODE=true")) {
    throw new Error("Demo banner should mention MOCK_MODE=true: " + banner);
  }
  step("landing shows the demo-mode banner (MOCK_MODE=true -> auth, AI and email all mock)");
  await page.getByTestId("theme-toggle").click();
  if (!(await page.evaluate(() => document.documentElement.classList.contains("dark")))) {
    throw new Error("Theme toggle did not add the dark class");
  }
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/phase6-landing-dark.png`, fullPage: false });
  await page.getByTestId("theme-toggle").click();
  step("dark-mode toggle works and landing looks right in dark mode");

  // ---------------------------------------------------------------- Sign in + seed
  const email = `phase6.${Date.now()}@example.com`;
  await page.goto(`${BASE}/login?next=/trips`, { waitUntil: "networkidle" });
  await page.getByTestId("auth-email").fill(email);
  await page.getByTestId("auth-password").fill("route-check");
  await page.getByTestId("email-submit").click();
  await page.waitForURL(`${BASE}/trips`, { timeout: 15000 });
  await page.getByTestId("trips-empty").waitFor({ timeout: 15000 });

  const seed = await page.evaluate(async () => {
    const res = await fetch("/api/generate-trip", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        startCity: "Mumbai",
        destination: "Udaipur",
        startDate: "2027-02-10",
        endDate: "2027-02-12",
        travellers: 3,
        totalBudget: 40000,
        travelType: "cultural",
        interests: ["history", "food"],
        foodPreference: "vegetarian",
        stayPreference: "boutique_homestay",
        transportPreference: "auto_rickshaw_taxi",
      }),
    });
    const body = await res.json().catch(() => null);
    return { status: res.status, id: body?.trip?.id ?? null, error: body?.error ?? null };
  });
  if (seed.status !== 201 || !seed.id) throw new Error("Seed failed: " + JSON.stringify(seed));
  const tripId = seed.id;
  step("signed in (mock) and seeded a trip");

  // ---------------------------------------------------------------- /trips loading state
  const delayList = async (route) => {
    await sleep(1300);
    await route.continue();
  };
  const isTripsList = (url) => url.pathname === "/api/trips";
  await page.route(isTripsList, delayList);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByTestId("trips-loading").waitFor({ timeout: 6000 });
  await page.getByTestId("trips-list").waitFor({ timeout: 15000 });
  await page.unroute(isTripsList, delayList);
  step("/trips shows a labelled loading state before the list appears");

  // ---------------------------------------------------------------- /trips error state + retry
  const failList = (route) =>
    route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "Simulated list outage" }) });
  await page.route(isTripsList, failList);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByTestId("trips-error").waitFor({ timeout: 15000 });
  const listError = await page.getByTestId("trips-error").innerText();
  if (!listError.includes("Simulated list outage")) throw new Error("/trips error UI missing message: " + listError);
  await page.unroute(isTripsList, failList);
  await page.getByTestId("trips-error").getByRole("button", { name: /try again/i }).click();
  await page.getByTestId("trips-list").waitFor({ timeout: 15000 });
  errors.length = 0; // the intentional 503 above logs a resource error in the browser console
  step("/trips error state shows the server message and Try again recovers");

  // ---------------------------------------------------------------- Trip loading state
  const tripApi = `/api/trips/${tripId}`;
  const isTripApi = (url) => url.pathname === tripApi;
  const delayTrip = async (route) => {
    await sleep(1300);
    await route.continue();
  };
  await page.route(isTripApi, delayTrip);
  await page.goto(`${BASE}/trips/${tripId}`, { waitUntil: "domcontentloaded" });
  await page.getByTestId("trip-loading").waitFor({ timeout: 6000 });
  await page.getByTestId("trip-title").waitFor({ timeout: 15000 });
  await page.unroute(isTripApi, delayTrip);
  step("trip page shows a loading skeleton, then the trip");

  // ---------------------------------------------------------------- Trip error state + retry
  const failTrip = (route) =>
    route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "Simulated trip outage" }) });
  await page.route(isTripApi, failTrip);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByTestId("trip-load-error").waitFor({ timeout: 15000 });
  const tripError = await page.getByTestId("trip-load-error").innerText();
  if (!tripError.includes("Simulated trip outage")) throw new Error("Trip error UI missing message: " + tripError);
  await page.unroute(isTripApi, failTrip);
  await page.getByTestId("trip-load-error").getByRole("button", { name: /try again/i }).click();
  await page.getByTestId("trip-title").waitFor({ timeout: 15000 });
  errors.length = 0;
  step("trip error state shows the server message and Try again recovers");

  // ---------------------------------------------------------------- Owner trip dark mode
  await page.getByTestId("theme-toggle").click();
  if (!(await page.evaluate(() => document.documentElement.classList.contains("dark")))) {
    throw new Error("Could not switch the trip page to dark mode");
  }
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${SHOTS}/phase6-trip-dark.png`, fullPage: true });
  await page.getByTestId("open-booking").click();
  await page.getByTestId("booking-dialog").waitFor();
  await page.screenshot({ path: `${SHOTS}/phase6-booking-dark.png`, fullPage: false });
  await page.getByTestId("booking-cancel").click();
  await page.getByTestId("booking-dialog").waitFor({ state: "detached" });
  step("owner trip page + booking dialog screenshots captured in dark mode");

  // ---------------------------------------------------------------- Owner trip print styles
  await page.emulateMedia({ media: "print" });
  const printChecks = async (pg, label, opts) => {
    const visible = async (testId) => pg.getByTestId(testId).first().isVisible();
    for (const id of opts.mustSee) {
      if (!(await visible(id))) throw new Error(`${label} print: expected ${id} to be visible`);
    }
    for (const id of opts.mustHide) {
      if (await pg.getByTestId(id).first().isVisible()) throw new Error(`${label} print: expected ${id} to be hidden`);
    }
    if (await pg.locator("header.print\\:hidden").first().isVisible()) {
      throw new Error(`${label} print: site navbar should be hidden`);
    }
    if (await pg.locator("footer").first().isVisible()) throw new Error(`${label} print: footer should be hidden`);
    if (opts.titleTestId) {
      const box = await pg.getByTestId(opts.titleTestId).boundingBox();
      if (!box || box.height < 10) throw new Error(`${label} print: heading is missing from the printed page`);
    }
  };
  await printChecks(page, "owner trip", {
    mustSee: ["budget-card", "day-card-1", "day-card-2", "day-card-3", "trip-days"],
    mustHide: ["mode-banner", "edit-trip-open", "regenerate-day-1", "open-booking", "trip-map-card", "sample-itinerary-notice", "booking-cta"],
    titleTestId: "trip-title",
  });
  await page.screenshot({ path: `${SHOTS}/phase6-print-trip.png`, fullPage: true });
  const tripPdf = `${SHOTS}/phase6-trip.pdf`;
  await page.pdf({ path: tripPdf, format: "A4", printBackground: true, preferCSSPageSize: true });
  const tripPdfSize = statSync(tripPdf).size;
  console.log("  owner trip print PDF bytes:", tripPdfSize);
  if (tripPdfSize < 20000) throw new Error("Owner trip PDF looks empty: " + tripPdfSize + " bytes");
  await page.emulateMedia({ media: "screen" });
  step("print styles on the owner trip: title + days + budget stay, nav/actions/regeneration/map/banner hidden, PDF generated");

  // Back to light mode, create a share link.
  await page.getByTestId("theme-toggle").click();
  await page.getByTestId("share-trip-open").click();
  await page.getByTestId("share-dialog").waitFor();
  await page.getByTestId("share-create").click();
  const shareUrl = (await page.getByTestId("share-url").inputValue()).trim();
  if (!/\/share\/[A-Za-z0-9_-]{20,}$/.test(shareUrl)) throw new Error("Unexpected share URL: " + shareUrl);
  await page.getByTestId("share-close").click();
  await page.getByTestId("share-dialog").waitFor({ state: "detached" });
  step("share link created for print/dark audit: " + shareUrl.replace(/\/share\/.+/, "/share/…"));

  // ---------------------------------------------------------------- Public share page: signed out
  const guestCtx = await browser.newContext({ viewport: { width: 1360, height: 950 } });
  const guestPage = await guestCtx.newPage();
  const guestErrors = [];
  guestPage.on("console", (msg) => {
    if (msg.type() === "error") guestErrors.push(msg.text());
  });
  guestPage.on("pageerror", (err) => guestErrors.push(`pageerror: ${err.message}`));
  const shareRes = await guestPage.goto(shareUrl, { waitUntil: "domcontentloaded" });
  if (shareRes?.status() !== 200) throw new Error("Share page status: " + shareRes?.status());
  await guestPage.getByTestId("shared-trip").waitFor({ timeout: 20000 });
  await guestPage.getByTestId("trip-map-card").waitFor();
  // The map canvas only renders after the client bundle has hydrated, so the
  // theme toggle is guaranteed to be interactive by now.
  await guestPage.getByTestId("trip-map-canvas").waitFor({ timeout: 20000 });
  for (const forbidden of ["open-booking", "regenerate-day-1", "edit-trip-open", "delete-trip-open", "share-trip-open", "booking-cta"]) {
    if ((await guestPage.getByTestId(forbidden).count()) !== 0) {
      throw new Error("Share page must not expose owner/booking controls: " + forbidden);
    }
  }
  // Share page in dark mode.
  await guestPage.getByTestId("theme-toggle").click();
  if (!(await guestPage.evaluate(() => document.documentElement.classList.contains("dark")))) {
    throw new Error("Share page dark toggle failed");
  }
  await guestPage.waitForTimeout(700);
  await guestPage.screenshot({ path: `${SHOTS}/phase6-share-dark.png`, fullPage: true });
  await guestPage.getByTestId("theme-toggle").click();
  // Share page print styles.
  await guestPage.emulateMedia({ media: "print" });
  await printChecks(guestPage, "share page", {
    mustSee: ["shared-trip", "budget-card", "day-card-1", "day-card-2", "day-card-3", "shared-trip-days"],
    mustHide: ["mode-banner", "trip-map-card"],
  });
  const shareH1 = await guestPage.locator("h1").first().boundingBox();
  if (!shareH1 || shareH1.height < 10) throw new Error("Share page title is missing in print");
  await guestPage.screenshot({ path: `${SHOTS}/phase6-print-share.png`, fullPage: true });
  const sharePdf = `${SHOTS}/phase6-share.pdf`;
  await guestPage.pdf({ path: sharePdf, format: "A4", printBackground: true, preferCSSPageSize: true });
  const sharePdfSize = statSync(sharePdf).size;
  console.log("  share page print PDF bytes:", sharePdfSize);
  if (sharePdfSize < 20000) throw new Error("Share PDF looks empty: " + sharePdfSize + " bytes");
  await guestPage.emulateMedia({ media: "screen" });
  if (guestErrors.length) throw new Error("Share page console errors: " + guestErrors.join(" | "));
  await guestCtx.close();
  step("public share page: read-only (no owner/booking controls), dark mode OK, print keeps title/days/budget and hides map/chrome, PDF generated");

  // ---------------------------------------------------------------- Mobile audit (390px)
  const mobileCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const m = await mobileCtx.newPage();
  const mErrors = [];
  m.on("console", (msg) => {
    if (msg.type() === "error") mErrors.push(msg.text());
  });
  m.on("pageerror", (err) => mErrors.push(`pageerror: ${err.message}`));

  await m.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await checkOverflow(m, "mobile /");
  await m.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await checkOverflow(m, "mobile /login");

  // Wizard: check overflow on every step.
  await m.goto(`${BASE}/login?next=/plan`, { waitUntil: "networkidle" });
  await m.getByTestId("auth-email").fill(email);
  await m.getByTestId("auth-password").fill("route-check");
  await m.getByTestId("email-submit").click();
  await m.waitForURL(`${BASE}/plan`, { timeout: 15000 });
  await m.getByTestId("start-city").waitFor();
  await checkOverflow(m, "mobile /plan step 1");
  await m.getByTestId("start-city").fill("Mumbai");
  await m.getByTestId("destination").fill("Udaipur");
  await m.getByTestId("start-date").fill("2027-02-10");
  await m.getByTestId("end-date").fill("2027-02-13");
  await m.getByTestId("travellers").fill("3");
  await m.getByTestId("total-budget").fill("45000");
  await m.getByTestId("next-step").click();
  await m.getByTestId("travel-type-cultural").waitFor();
  await checkOverflow(m, "mobile /plan step 2");
  await m.getByTestId("travel-type-cultural").click();
  await m.getByTestId("interest-history").click();
  await m.getByTestId("interest-food").click();
  await m.getByTestId("next-step").click();
  await m.getByTestId("food-preference").waitFor();
  await checkOverflow(m, "mobile /plan step 3");
  await m.getByTestId("next-step").click();
  await m.getByTestId("review-summary").waitFor();
  await checkOverflow(m, "mobile /plan step 4");
  await m.screenshot({ path: `${SHOTS}/phase6-mobile-plan.png`, fullPage: true });

  await m.goto(`${BASE}/trips`, { waitUntil: "networkidle" });
  await m.getByTestId("trips-list").waitFor({ timeout: 15000 });
  await checkOverflow(m, "mobile /trips");
  await m.screenshot({ path: `${SHOTS}/phase6-mobile-trips.png`, fullPage: true });

  await m.goto(`${BASE}/trips/${tripId}`, { waitUntil: "domcontentloaded" });
  await m.getByTestId("trip-title").waitFor({ timeout: 20000 });
  await m.getByTestId("trip-map-canvas").waitFor({ timeout: 15000 });
  await checkOverflow(m, "mobile /trips/[id]");
  await m.screenshot({ path: `${SHOTS}/phase6-mobile-trip.png`, fullPage: false });

  await m.goto(shareUrl, { waitUntil: "domcontentloaded" });
  await m.getByTestId("shared-trip").waitFor({ timeout: 20000 });
  await m.getByTestId("trip-map-canvas").waitFor({ timeout: 15000 });
  await checkOverflow(m, "mobile /share/[token]");
  await m.screenshot({ path: `${SHOTS}/phase6-mobile-share.png`, fullPage: false });

  if (mErrors.length) throw new Error("Mobile console errors: " + mErrors.join(" | "));
  await mobileCtx.close();
  step("mobile 390px: no horizontal overflow on /, /login, /plan (all 4 steps), /trips, /trips/[id], /share/[token]; no console errors");

  if (errors.length) throw new Error("Console errors on desktop flow: " + errors.join(" | "));
  console.log("PHASE 6 AUDIT PASSED");
} catch (error) {
  console.error("PHASE 6 AUDIT FAILED:", error.message);
  await page.screenshot({ path: `${SHOTS}/phase6-failure.png`, fullPage: true }).catch(() => {});
  console.error("console errors so far:", errors);
  process.exitCode = 1;
} finally {
  await browser.close();
}
