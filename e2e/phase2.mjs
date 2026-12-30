// Phase 2 E2E: sign in (mock) -> plan wizard -> generate (mock AI) -> trip page -> regenerate one day -> budget checks.
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({ viewport: { width: 1360, height: 950 } });
const page = await context.newPage();
const errors = [];
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});
page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
const step = (name) => console.log(`- ${name}`);

try {
  // 1. Gate on /plan
  await page.goto(`${BASE}/plan`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Sign in to start planning" }).waitFor();
  step("gate visible for signed-out visitor");
  await page.getByRole("link", { name: /Sign in to continue/ }).click();
  await page.waitForURL(/\/login\?next=(%2F|\/)plan/);
  await page.getByTestId("mock-auth-notice").waitFor();
  step("login page shows mock-mode notice");

  // 2. Demo sign in -> redirected back to /plan
  await page.getByTestId("google-signin").click();
  await page.waitForURL(`${BASE}/plan`, { timeout: 15000 });
  await page.getByTestId("start-city").waitFor();
  step("demo sign-in redirected to /plan wizard");

  // 3. Step 1
  await page.getByTestId("next-step").click();
  await page.getByText("Start city is required").first().waitFor();
  step("step 1 blocks empty required fields");
  await page.getByTestId("start-city").fill("Mumbai");
  await page.getByTestId("destination").fill("Udaipur");
  await page.getByTestId("start-date").fill("2027-02-10");
  await page.getByTestId("end-date").fill("2027-02-13");
  await page.getByTestId("travellers").fill("3");
  await page.getByTestId("total-budget").fill("45000");
  await page.getByTestId("next-step").click();

  // 4. Step 2: style + interests
  await page.getByTestId("travel-type-cultural").click();
  await page.getByTestId("next-step").click();
  await page.getByText("Pick at least one interest").first().waitFor();
  step("step 2 requires at least one interest");
  await page.getByTestId("interest-history").click();
  await page.getByTestId("interest-food").click();
  await page.getByTestId("interest-photography").click();
  await page.getByTestId("next-step").click();

  // 5. Step 3
  await page.getByTestId("food-preference").selectOption("vegetarian");
  await page.getByTestId("cuisine-notes").fill("Nut allergy; love trying local thali");
  await page.getByTestId("stay-preference").selectOption("boutique_homestay");
  await page.getByTestId("transport-preference").selectOption("auto_rickshaw_taxi");
  await page.getByTestId("next-step").click();

  // 6. Review
  const summary = await page.getByTestId("review-summary").innerText();
  for (const needle of ["Udaipur", "Mumbai", "4 days", "3 travellers", "₹45,000", "Cultural"]) {
    if (!summary.includes(needle)) throw new Error(`Review summary missing "${needle}":\n${summary}`);
  }
  step("review summary shows entered details");
  await page.getByTestId("generate-trip").click();
  await page.waitForURL(/\/trips\/[0-9a-f-]{20,}/, { timeout: 60000 });
  const tripUrl = page.url();
  step(`generated trip -> ${tripUrl}`);

  // 7. Trip page checks
  await page.getByTestId("trip-title").waitFor();
  const title = await page.getByTestId("trip-title").innerText();
  console.log("  trip title:", title);
  if (title !== "4-day cultural trip to Udaipur") throw new Error(`Unexpected title: ${title}`);
  await page.getByTestId("sample-itinerary-notice").waitFor();
  const dayCards = await page.locator('[data-testid^="day-card-"]').count();
  if (dayCards !== 4) throw new Error(`Expected 4 day cards, got ${dayCards}`);
  step("sample notice + 4 day cards present");
  const notOnMap = await page.locator("text=Not on map").count();
  console.log("  activities not on map:", notOnMap);
  if (notOnMap !== 0) throw new Error("Expected every mock activity to be geocoded to the destination");
  step("all 16 activities geocoded (destination lookup) and no place skipped");

  const totalText = await page.getByTestId("budget-total").innerText();
  const perPersonText = await page.getByTestId("budget-per-person").innerText();
  const totalNum = Number(totalText.replace(/[^0-9]/g, ""));
  const perPersonNum = Number(perPersonText.replace(/[^0-9]/g, ""));
  const statusText = await page.getByTestId("budget-status").innerText();
  console.log(`  budget total=${totalText}, per person=${perPersonText}, status=${statusText}`);
  if (Math.round(totalNum / 3) !== perPersonNum) throw new Error("Per-person is not round(total/3)");
  if (!statusText.includes("Within budget")) throw new Error("Mock plan should be within budget");
  if (totalNum > 45000) throw new Error("Mock plan exceeds budget");
  // Sum of budget lines must equal total
  const lineAmounts = await page.locator('[data-testid^="budget-line-"] .font-mono').allInnerTexts();
  const lineSum = lineAmounts.reduce((sum, text) => sum + Number(text.replace(/[^0-9]/g, "")), 0);
  if (lineSum !== totalNum) throw new Error(`Budget lines (${lineSum}) != total (${totalNum})`);
  if (lineAmounts.length !== 5) throw new Error(`Expected 5 budget lines, got ${lineAmounts.length}`);
  step("budget totals, per-person, lines and within-budget status consistent");

  // Budget warning can be triggered: not via UI yet (edit comes later) - check API validation error path
  const badApi = await page.evaluate(async () => {
    const res = await fetch("/api/generate-trip", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ destination: "X" }),
    });
    return { status: res.status, body: await res.json() };
  });
  if (badApi.status !== 400 || !badApi.body.error) throw new Error(`Expected 400 validation error, got ${JSON.stringify(badApi)}`);
  step("generate API rejects invalid body with 400: " + badApi.body.error);

  // 8. Regenerate day 2
  const day2Before = await page.getByTestId("day-card-2").innerText();
  const day1Before = await page.getByTestId("day-card-1").innerText();
  const day3Before = await page.getByTestId("day-card-3").innerText();
  await page.getByTestId("regenerate-day-2").click();
  // Mock regeneration is near-instant; the in-progress indicator may vanish before we can observe it.
  await page.getByTestId("trip-notice").waitFor({ timeout: 30000 });
  const notice = await page.getByTestId("trip-notice").innerText();
  console.log("  notice:", notice);
  if (!notice.includes("Day 2 was replaced")) throw new Error("Unexpected regenerate notice: " + notice);
  const day2After = await page.getByTestId("day-card-2").innerText();
  const day1After = await page.getByTestId("day-card-1").innerText();
  const day3After = await page.getByTestId("day-card-3").innerText();
  if (day2After === day2Before) throw new Error("Day 2 did not change after regenerate");
  if (day1After !== day1Before) throw new Error("Day 1 changed after regenerating day 2");
  if (day3After !== day3Before) throw new Error("Day 3 changed after regenerating day 2");
  step("day 2 regenerated; other days untouched");

  const totalAfter = await page.getByTestId("budget-total").innerText();
  const perPersonAfter = await page.getByTestId("budget-per-person").innerText();
  console.log(`  budget after regenerate: ${totalAfter} / per person ${perPersonAfter}`);
  const totalAfterNum = Number(totalAfter.replace(/[^0-9]/g, ""));
  if (Math.round(totalAfterNum / 3) !== Number(perPersonAfter.replace(/[^0-9]/g, ""))) {
    throw new Error("Per-person not recomputed after regenerate");
  }

  // 9. Reload persistence in mock store
  // MapLibre's long-lived worker keeps Playwright's "networkidle" from settling on map pages,
  // so wait for DOM + the trip view + the map instead.
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByTestId("trip-title").waitFor({ timeout: 20000 });
  await page.getByTestId("trip-map-canvas").waitFor({ timeout: 20000 });
  if ((await page.getByTestId("trip-title").innerText()) !== title) throw new Error("Trip changed after reload");
  step("trip persists across reload (server store)");

  // Screenshots
  await page.screenshot({ path: "C:/Users/NCV/AppData/Local/Temp/opencode/trip-light.png", fullPage: true });

  // 10. Not found + API auth guards
  await page.goto(`${BASE}/trips/00000000-0000-4000-8000-000000000000`, { waitUntil: "domcontentloaded" });
  await page.getByTestId("trip-not-found").waitFor({ timeout: 20000 });
  await page.getByText("Trip not found").first().waitFor();
  step("unknown trip id shows not-found state");

  // API guards without a session cookie
  const anon = await browser.newContext();
  const anonRes = await anon.request.get(`${BASE}/api/trips/${tripUrl.split("/").pop()}`);
  const anonGen = await anon.request.post(`${BASE}/api/generate-trip`, { data: { destination: "Goa" } });
  console.log("  anonymous GET /api/trips/:id ->", anonRes.status(), "| anonymous POST /api/generate-trip ->", anonGen.status());
  if (anonRes.status() !== 401 || anonGen.status() !== 401) throw new Error("API routes must reject anonymous requests");
  await anon.close();
  step("API routes reject anonymous requests with 401");
  console.log("PHASE 2 E2E PASSED");
} catch (error) {
  console.error("PHASE 2 E2E FAILED:", error.message);
  await page.screenshot({ path: "C:/Users/NCV/AppData/Local/Temp/opencode/phase2-failure.png", fullPage: true }).catch(() => {});
  console.error("console errors:", errors);
  process.exitCode = 1;
} finally {
  await browser.close();
}
