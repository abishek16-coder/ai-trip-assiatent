import { chromium } from "@playwright/test";

const BASE = "http://localhost:3000";
const SHOTS = "C:/Users/NCV/AppData/Local/Temp/opencode";
const email = `audit+${Date.now()}@payanam.test`;
const password = "Test1234!";
const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
const page = await context.newPage();
const logs = [];
page.on("console", (m) => {
  if (m.type() === "error") {
    const t = m.text();
    if (!/hydrated but some attributes/i.test(t) && !/Download the React DevTools/i.test(t)) logs.push(`CONSOLE: ${t.slice(0, 300)}`);
  }
});
page.on("pageerror", (e) => logs.push(`PAGEERROR: ${e.message.slice(0, 300)}`));
const failed = [];
page.on("requestfailed", (r) => failed.push(`${r.method()} ${r.url().slice(0, 140)} :: ${r.failure()?.errorText}`));
page.on("response", (r) => {
  if (r.status() >= 400) failed.push(`HTTP ${r.status()} ${r.request().method()} ${r.url().slice(0, 140)}`);
});

function step(name, ok, extra = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${extra ? " :: " + extra : ""}`);
}

// --- 1. Signup ---
await page.goto(`${BASE}/login?mode=signup`, { waitUntil: "networkidle" });
await page.screenshot({ path: `${SHOTS}/fn-signup.png` });
await page.getByTestId("auth-name").fill("Audit Traveller");
await page.getByTestId("auth-email").fill(email);
await page.getByTestId("auth-password").fill(password);
await page.getByTestId("email-submit").click();
await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 15000 }).catch(() => {});
step("signup redirects away from /login", !page.url().includes("/login"), page.url());

// --- 2. Plan wizard ---
await page.goto(`${BASE}/plan`, { waitUntil: "networkidle" });
await page.waitForSelector('[data-testid="destination"]', { timeout: 15000 });
await page.getByTestId("start-city").fill("Chennai");
await page.getByTestId("destination").fill("Jaipur, Rajasthan");
const future = new Date(Date.now() + 21 * 86400000);
const fmt = (d) => d.toISOString().slice(0, 10);
const start = fmt(future);
const end = fmt(new Date(future.getTime() + 3 * 86400000));
await page.getByTestId("start-date").fill(start);
await page.getByTestId("end-date").fill(end);
await page.getByTestId("travellers").fill("2");
await page.getByTestId("total-budget").fill("45000");
await page.screenshot({ path: `${SHOTS}/fn-plan-step1.png`, fullPage: true });
await page.getByTestId("next-step").click();
await page.waitForTimeout(400);
step("plan step 2 visible", await page.locator('[data-testid="next-step"]').isVisible());
await page.screenshot({ path: `${SHOTS}/fn-plan-step2.png`, fullPage: true });
await page.getByTestId("interest-food").click().catch(async () => {
  await page.getByRole("button", { name: /Food & street eats/i }).click();
});
await page.getByTestId("next-step").click();
await page.waitForTimeout(400);
await page.screenshot({ path: `${SHOTS}/fn-plan-step3.png`, fullPage: true });
await page.getByTestId("next-step").click();
await page.waitForTimeout(500);
await page.screenshot({ path: `${SHOTS}/fn-plan-review.png`, fullPage: true });
const gen = page.getByTestId("generate-trip");
step("generate button visible", await gen.isVisible());
await gen.click();
// wait for redirect to trip
try {
  await page.waitForURL(/\/trips\/[^/]+$/, { timeout: 120000 });
} catch {}
step("generated & redirected to trip", /\/trips\/[^/]+$/.test(new URL(page.url()).pathname), page.url());
const tripUrl = page.url();
await page.waitForLoadState("networkidle").catch(() => {});
await page.waitForTimeout(1500);
await page.screenshot({ path: `${SHOTS}/fn-trip-desktop.png`, fullPage: true });
step("trip title visible", await page.getByTestId("trip-title").isVisible().catch(() => false));
const sampleNotice = await page.getByTestId("sample-itinerary-notice").count();
console.log(`INFO sample itinerary notice count=${sampleNotice}`);

// --- 3. Trip page interactions ---
// edit dialog
await page.getByTestId("edit-trip-open").click();
await page.waitForTimeout(400);
await page.screenshot({ path: `${SHOTS}/fn-edit-dialog.png` });
const editDialog = page.getByRole("dialog");
step("edit dialog opens", await editDialog.isVisible().catch(() => false));
const saveBtn = editDialog.getByRole("button", { name: /save/i });
if (await saveBtn.count()) {
  await saveBtn.click();
  await page.waitForTimeout(1200);
  step("edit dialog closes after save", !(await editDialog.isVisible().catch(() => false)));
} else {
  await page.keyboard.press("Escape");
}
// share dialog
await page.getByTestId("share-trip-open").click();
await page.waitForTimeout(500);
await page.screenshot({ path: `${SHOTS}/fn-share-dialog-idle.png` });
const shareDialog = page.getByRole("dialog");
step("share dialog opens", await shareDialog.isVisible().catch(() => false));
const createShare = shareDialog.getByRole("button", { name: /create share link|create link|share/i });
console.log("INFO share buttons:", await shareDialog.getByRole("button").allTextContents());
if (await createShare.count()) {
  await createShare.first().click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/fn-share-dialog-active.png` });
  const shareInput = shareDialog.locator("input");
  const shareUrl = (await shareInput.count()) ? await shareInput.first().inputValue() : "";
  console.log("INFO shareUrl:", shareUrl);
  if (shareUrl) {
    const shared = await context.newPage();
    const shareErrors = [];
    shared.on("pageerror", (e) => shareErrors.push(e.message));
    shared.on("console", (m) => { if (m.type() === "error") shareErrors.push(m.text().slice(0, 200)); });
    await shared.goto(shareUrl, { waitUntil: "networkidle" });
    await shared.waitForTimeout(1200);
    await shared.screenshot({ path: `${SHOTS}/fn-shared-page.png`, fullPage: true });
    step("shared page loads itinerary", await shared.getByTestId("shared-trip").isVisible().catch(() => false), `errors=${JSON.stringify(shareErrors.slice(0, 3))}`);
    await shared.close();
  }
}
await page.keyboard.press("Escape");
await page.waitForTimeout(300);

// booking dialog
await page.getByTestId("open-booking").click();
await page.waitForTimeout(500);
await page.screenshot({ path: `${SHOTS}/fn-booking-dialog.png` });
const bookingDialog = page.getByRole("dialog");
step("booking dialog opens", await bookingDialog.isVisible().catch(() => false));
console.log("INFO booking inputs:", await bookingDialog.locator("input, textarea, select").count());
await page.keyboard.press("Escape");

// regenerate day
const regen = page.getByTestId("regenerate-day-1");
if (await regen.count()) {
  await regen.first().click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/fn-regen-confirm.png` });
  const confirm = page.getByRole("dialog").getByRole("button", { name: /regenerate|replace|yes/i });
  if (await confirm.count()) {
    await confirm.first().click();
    await page.waitForTimeout(20000);
    await page.waitForLoadState("networkidle").catch(() => {});
    await page.screenshot({ path: `${SHOTS}/fn-after-regen.png`, fullPage: true });
    step("regen day completed", (await page.getByTestId("regenerating-status").count()) === 0);
  } else {
    await page.keyboard.press("Escape");
  }
}

// --- 4. Trips list ---
await page.goto(`${BASE}/trips`, { waitUntil: "networkidle" });
await page.waitForTimeout(1000);
await page.screenshot({ path: `${SHOTS}/fn-trips-list.png`, fullPage: true });
step("trips list shows cards", (await page.getByTestId("trips-list").locator("> li").count()) >= 1, `count=${await page.getByTestId("trips-list").locator("> li").count()}`);
// duplicate
const dup = page.getByTestId("trip-duplicate").first();
if (await dup.count()) {
  await dup.click();
  await page.waitForTimeout(1800);
  const n = await page.getByTestId("trips-list").locator("> li").count();
  step("duplicate adds a card", n >= 2, `count=${n}`);
  await page.screenshot({ path: `${SHOTS}/fn-trips-after-dup.png`, fullPage: true });
}
// mobile view of trips
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(500);
await page.screenshot({ path: `${SHOTS}/fn-trips-mobile.png`, fullPage: true });
const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
step("trips mobile no overflow", mobileOverflow <= 1, `overflow=${mobileOverflow}`);
// open trip mobile
await page.goto(tripUrl, { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
await page.screenshot({ path: `${SHOTS}/fn-trip-mobile.png`, fullPage: true });
const tripOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
step("trip mobile no overflow", tripOverflow <= 1, `overflow=${tripOverflow}`);
await page.setViewportSize({ width: 1360, height: 900 });

// --- 5. Dark mode on key pages ---
await page.emulateMedia({ colorScheme: "dark" });
await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
await page.waitForTimeout(4500);
await page.screenshot({ path: `${SHOTS}/fn-home-dark.png` });
await page.goto(`${BASE}/trips`, { waitUntil: "networkidle" });
await page.waitForTimeout(800);
await page.screenshot({ path: `${SHOTS}/fn-trips-dark.png`, fullPage: true });
await page.goto(tripUrl, { waitUntil: "networkidle" });
await page.waitForTimeout(1000);
await page.screenshot({ path: `${SHOTS}/fn-trip-dark.png`, fullPage: true });
await page.emulateMedia({ colorScheme: "light" });

// --- 6. Delete duplicate ---
await page.goto(`${BASE}/trips`, { waitUntil: "networkidle" });
await page.waitForTimeout(800);
const before = await page.getByTestId("trips-list").locator("> li").count();
await page.getByTestId("trip-delete").first().click();
await page.waitForTimeout(400);
await page.screenshot({ path: `${SHOTS}/fn-delete-dialog.png` });
const delDialog = page.getByRole("dialog");
const delConfirm = delDialog.getByRole("button", { name: /delete/i }).last();
if (await delConfirm.count()) {
  await delConfirm.click();
  await page.waitForTimeout(1800);
  const after = await page.getByTestId("trips-list").locator("> li").count();
  step("delete removes a card", after === before - 1, `before=${before} after=${after}`);
}

// --- 7. Logout + login ---
await page.getByTestId("user-menu").click();
await page.waitForTimeout(300);
await page.screenshot({ path: `${SHOTS}/fn-user-menu.png` });
await page.getByTestId("sign-out").click();
await page.waitForTimeout(1500);
await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await page.getByTestId("auth-email").fill(email);
await page.getByTestId("auth-password").fill(password);
await page.getByTestId("email-submit").click();
await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 15000 }).catch(() => {});
step("login redirects away", !page.url().includes("/login"), page.url());

// forgot password
await page.goto(`${BASE}/login?mode=reset`, { waitUntil: "networkidle" });
await page.getByTestId("auth-email").fill(email);
await page.getByTestId("email-submit").click();
await page.waitForTimeout(2500);
await page.screenshot({ path: `${SHOTS}/fn-reset-sent.png` });
step("reset notice shown", (await page.getByTestId("auth-notice").count()) > 0, await page.getByTestId("auth-notice").textContent().catch(() => ""));

console.log("\n--- LOGS ---");
for (const l of logs) console.log(l);
console.log("\n--- FAILED/4xx ---");
for (const f of new Set(failed)) console.log(f);
await browser.close();
