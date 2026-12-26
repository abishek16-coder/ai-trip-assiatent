// Phase 5 E2E: booking REQUEST flow.
// UI: prefilled form -> validation -> submit -> reference ID + mock-email note ->
// close -> trip notice. API: save/status shape, validation, 401/404, per-user
// rate limit (8/hr -> 429 + Retry-After), mobile dialog fit, no console errors.
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOTS = "C:/Users/NCV/AppData/Local/Temp/opencode";
const REF_RE = /^RW-[A-HJ-NP-Z2-9]{8}$/;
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
  // 1. Sign in with a fresh mock account.
  const emailA = `phase5.${Date.now()}@example.com`;
  await page.goto(`${BASE}/login?next=/trips`, { waitUntil: "networkidle" });
  await page.getByTestId("auth-email").fill(emailA);
  await page.getByTestId("auth-password").fill("route-check");
  await page.getByTestId("email-submit").click();
  await page.waitForURL(`${BASE}/trips`, { timeout: 15000 });
  await page.getByTestId("trips-empty").waitFor({ timeout: 15000 });

  // 2. Seed a trip through the generation API.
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
        cuisineNotes: "SECRET-NOTE-udaipur-only",
        stayPreference: "boutique_homestay",
        transportPreference: "auto_rickshaw_taxi",
      }),
    });
    const body = await res.json().catch(() => null);
    return { status: res.status, id: body?.trip?.id ?? null, error: body?.error ?? null };
  });
  if (seed.status !== 201 || !seed.id) throw new Error("Seed failed: " + JSON.stringify(seed));
  const tripId = seed.id;
  step("signed in with fresh account and seeded a 3-day Udaipur trip");

  // 3. Owner trip page shows the booking call-to-action.
  await page.goto(`${BASE}/trips/${tripId}`, { waitUntil: "domcontentloaded" });
  await page.getByTestId("trip-title").waitFor({ timeout: 20000 });
  await page.getByTestId("booking-cta").waitFor();
  const ctaText = await page.getByTestId("booking-cta").innerText();
  if (!/request only/i.test(ctaText) || !/no payment/i.test(ctaText)) {
    throw new Error("Booking CTA should say request only / no payment: " + ctaText);
  }
  await page.getByTestId("open-booking").click();
  const dialog = page.getByTestId("booking-dialog");
  await dialog.waitFor();
  step("owner sees booking CTA and opens the request dialog");

  // 4. Prefill: email from account, travellers from trip, dates from trip.
  const prefill = {
    name: await page.getByTestId("booking-name").inputValue(),
    email: await page.getByTestId("booking-email").inputValue(),
    travellers: await page.getByTestId("booking-travellers").inputValue(),
    dates: await page.getByTestId("booking-dates").inputValue(),
    phone: await page.getByTestId("booking-phone").inputValue(),
    consent: await page.getByTestId("booking-consent").isChecked(),
  };
  console.log("  prefill:", JSON.stringify({ ...prefill, email: prefill.email.replace(/^.{3}/, "***") }));
  if (prefill.email !== emailA) throw new Error("Email should be prefilled from the signed-in account");
  if (!prefill.name.trim()) throw new Error("Name should be prefilled from the account display name");
  if (prefill.travellers !== "3") throw new Error("Travellers should come from the trip, got: " + prefill.travellers);
  if (!prefill.dates.includes("2027") || prefill.phone !== "" || prefill.consent) {
    throw new Error("Unexpected prefill defaults: " + JSON.stringify(prefill));
  }
  const dialogHtml = await dialog.innerHTML();
  for (const forbidden of ["card number", "CVV", "CVC", "Pay now", "Pay ₹"]) {
    if (dialogHtml.toLowerCase().includes(forbidden.toLowerCase())) throw new Error(`Booking dialog must not collect payment: ${forbidden}`);
  }
  step("dialog prefilled from account + trip; no payment fields");

  // 5. Validation: empty form, then bad phone.
  await page.getByTestId("booking-submit").click();
  await page.getByTestId("booking-phone-error").waitFor({ timeout: 5000 });
  const emptyPhoneErr = await page.getByTestId("booking-phone-error").innerText();
  const consentErr = await dialog.locator("#booking-consent-error").innerText();
  const formErr = await page.getByTestId("booking-error").innerText();
  if (!/phone/i.test(emptyPhoneErr) || !/confirm/i.test(consentErr) || !/highlighted fields/i.test(formErr)) {
    throw new Error(`Validation copy unexpected: ${emptyPhoneErr} | ${consentErr} | ${formErr}`);
  }
  if ((await page.getByTestId("booking-success").count()) !== 0) throw new Error("Invalid form must not succeed");
  await page.getByTestId("booking-phone").fill("not-a-phone");
  await page.getByTestId("booking-submit").click();
  await page.waitForFunction(() => document.querySelector('[data-testid="booking-phone"]')?.getAttribute("aria-invalid") === "true");
  await page.getByTestId("booking-phone-error").waitFor();
  if (!(await page.getByTestId("booking-phone-error").innerText()).match(/valid phone/i)) {
    throw new Error("Bad phone should show a format error");
  }
  step("client-side validation blocks missing phone/consent and malformed phone");

  // 6. Fill a valid request and submit.
  await page.getByTestId("booking-name").fill("Asha Patel");
  await page.getByTestId("booking-phone").fill("+91 98765 43210");
  await page.getByTestId("booking-email").fill("Asha.Patel@Example.com");
  await page.getByTestId("booking-dates").fill("10-12 Feb 2027 (flexible by a day)");
  await page.getByTestId("booking-notes").fill("Late arrival around 9pm.\nVegetarian breakfast please.");
  await page.getByTestId("booking-consent").check();
  if ((await page.getByTestId("booking-phone-error").count()) !== 0) {
    throw new Error("Editing the phone should clear its error immediately");
  }
  if ((await page.getByTestId("booking-error").count()) !== 0) {
    throw new Error("Editing fields should clear the validation summary");
  }
  await page.screenshot({ path: `${SHOTS}/phase5-booking-form.png`, fullPage: false });
  await page.getByTestId("booking-submit").click();
  await page.getByTestId("booking-success").waitFor({ timeout: 15000 });
  const referenceId = (await page.getByTestId("booking-reference").innerText()).trim();
  if (!REF_RE.test(referenceId)) throw new Error("Reference ID format unexpected: " + referenceId);
  const successText = await page.getByTestId("booking-success").innerText();
  for (const needle of ["request", "not a confirmed booking", "no payment"]) {
    if (!successText.toLowerCase().includes(needle)) throw new Error(`Success view missing "${needle}": ${successText}`);
  }
  await page.getByTestId("booking-email-mock-note").waitFor();
  const mockNote = await page.getByTestId("booking-email-mock-note").innerText();
  if (!/mock email/i.test(mockNote) || !mockNote.includes("GMAIL_USER")) throw new Error("Mock email note missing: " + mockNote);
  if ((await page.getByTestId("booking-email-warning").count()) !== 0) throw new Error("No failure warning expected in normal mock mode");
  if ((await page.getByTestId("booking-email-sent-note").count()) !== 0) throw new Error("Mock mode must not claim a real email was sent");
  await page.screenshot({ path: `${SHOTS}/phase5-booking-success.png`, fullPage: false });
  step(`submitted -> success view shows reference ${referenceId}, request-only disclaimers, and clearly labelled mock email note`);

  // 7. Close -> trip notice with the reference; reopening starts fresh and cancel works.
  await page.getByTestId("booking-done").click();
  await dialog.waitFor({ state: "detached" });
  const notice = await page.getByTestId("trip-notice").innerText();
  if (!notice.includes(referenceId) || !/demo mode/i.test(notice) || !/request/i.test(notice)) {
    throw new Error("Trip notice should include reference + demo note: " + notice);
  }
  await page.getByTestId("open-booking").click();
  await dialog.waitFor();
  const reopenedPhone = await page.getByTestId("booking-phone").inputValue();
  const reopenedConsent = await page.getByTestId("booking-consent").isChecked();
  if (reopenedPhone !== "" || reopenedConsent) throw new Error("Reopened dialog should be fresh, not retain the previous values");
  await page.getByTestId("booking-cancel").click();
  await dialog.waitFor({ state: "detached" });
  step("closing shows a trip notice with the reference; reopening resets the form; Cancel closes it");

  // Snapshot console errors from the positive UI flow before negative API tests.
  const uiErrors = [...errors];

  // 8. API contract via the signed-in page (same mock account).
  const payload = {
    name: "Ravi Kumar",
    phone: "+91-90000-11122",
    email: "Ravi.Kumar@Example.com",
    travellers: 2,
    preferredDates: "First week of March 2027",
    notes: "Window seat if possible.",
    consent: true,
  };
  const api = await page.evaluate(async ({ id, payload }) => {
    const post = async (body, raw) => {
      const res = await fetch(`/api/trips/${id}/booking`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: raw ?? JSON.stringify(body),
      });
      const json = await res.json().catch(() => null);
      return { status: res.status, json, retryAfter: res.headers.get("Retry-After") };
    };
    const bad = await post({ ...payload, consent: false, email: "not-an-email" });
    const malformed = await post(null, "{not json");
    const ok = await post(payload);
    return { bad, malformed, ok };
  }, { id: tripId, payload });
  if (api.bad.status !== 400) throw new Error("Invalid payload should be 400: " + JSON.stringify(api.bad));
  const badFields = api.bad.json?.fieldErrors ?? {};
  if (!badFields.consent || !badFields.email) throw new Error("400 should include consent + email field errors: " + JSON.stringify(badFields));
  if (api.malformed.status !== 400) throw new Error("Malformed JSON should be 400, got " + api.malformed.status);
  const okBody = api.ok.json;
  if (api.ok.status !== 201 || !okBody?.booking) throw new Error("Valid booking should be 201: " + JSON.stringify(api.ok));
  const b = okBody.booking;
  for (const [key, expected] of Object.entries({
    status: "new",
    emailStatus: "mock",
    emailMode: "mock",
    emailWarning: null,
    tripId,
    name: "Ravi Kumar",
    phone: "+91-90000-11122",
    email: "ravi.kumar@example.com",
    travellers: 2,
    preferredDates: "First week of March 2027",
    notes: "Window seat if possible.",
    consent: true,
    emailError: null,
  })) {
    const actual = key in okBody ? okBody[key] : b[key];
    if (actual !== expected) throw new Error(`Unexpected ${key}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
  if (!REF_RE.test(b.referenceId) || b.referenceId === referenceId) throw new Error("Second booking should have a distinct reference ID: " + b.referenceId);
  step(`API: 400 with fieldErrors for invalid payload, 400 for malformed JSON, 201 saved (status new, emailStatus mock, reference ${b.referenceId}, email normalized)`);

  // 9. Per-user rate limit: 8 allowed per hour. UI=1, this API run used 1 (bad/malformed don't count), 6 more -> 8; 9th -> 429.
  const burst = await page.evaluate(async ({ id, payload }) => {
    const post = async () => {
      const res = await fetch(`/api/trips/${id}/booking`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      return { status: res.status, retryAfter: res.headers.get("Retry-After"), error: (await res.json().catch(() => null))?.error ?? null };
    };
    const results = [];
    for (let i = 0; i < 7; i += 1) results.push(await post());
    return results;
  }, { id: tripId, payload });
  const allowed = burst.filter((r) => r.status === 201).length;
  const limited = burst.filter((r) => r.status === 429);
  console.log("  burst statuses:", burst.map((r) => r.status).join(","));
  if (allowed !== 6 || limited.length !== 1) throw new Error(`Expected 6 allowed then 1 limited, got: ${JSON.stringify(burst)}`);
  const limitHit = limited[0];
  const retry = Number(limitHit.retryAfter);
  if (!Number.isFinite(retry) || retry < 1 || retry > 3600 || !/booking requests/i.test(limitHit.error ?? "")) {
    throw new Error("429 should include Retry-After and a friendly wait message: " + JSON.stringify(limitHit));
  }
  step(`rate limit enforced: 8 booking requests/hour per user, 9th -> 429 (Retry-After ${limitHit.retryAfter}s)`);

  // 10. Anonymous + second-account access checks.
  const anonCtx = await browser.newContext();
  const anonPage = await anonCtx.newPage();
  await anonPage.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  const anon = await anonPage.evaluate(async ({ id, payload }) => {
    const res = await fetch(`/api/trips/${id}/booking`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return { status: res.status, error: (await res.json().catch(() => null))?.error ?? null };
  }, { id: tripId, payload });
  await anonCtx.close();
  if (anon.status !== 401) throw new Error("Anonymous booking POST should be 401, got " + anon.status);
  step("anonymous booking POST -> 401");

  const ctx2 = await browser.newContext();
  const page2 = await ctx2.newPage();
  await page2.goto(`${BASE}/login?next=/trips`, { waitUntil: "networkidle" });
  await page2.getByTestId("auth-email").fill(`phase5b.${Date.now()}@example.com`);
  await page2.getByTestId("auth-password").fill("route-check");
  await page2.getByTestId("email-submit").click();
  await page2.waitForURL(`${BASE}/trips`, { timeout: 15000 });
  await page2.getByTestId("trips-empty").waitFor({ timeout: 15000 });
  const cross = await page2.evaluate(async ({ id, payload }) => {
    const res = await fetch(`/api/trips/${id}/booking`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return { status: res.status, error: (await res.json().catch(() => null))?.error ?? null };
  }, { id: tripId, payload });
  await ctx2.close();
  if (cross.status !== 404) throw new Error("Another user booking on someone else's trip should be 404, got " + JSON.stringify(cross));
  step("another signed-in user booking on the trip -> 404 (owner-scoped)");

  // 11. Mobile: open dialog at 390px, no horizontal overflow, form scrolls and submits.
  const mobileCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const mPage = await mobileCtx.newPage();
  const mErrors = [];
  mPage.on("console", (msg) => {
    if (msg.type() === "error") mErrors.push(msg.text());
  });
  mPage.on("pageerror", (err) => mErrors.push(`pageerror: ${err.message}`));
  await mPage.goto(`${BASE}/login?next=${encodeURIComponent(`/trips/${tripId}`)}`, { waitUntil: "networkidle" });
  // Sign in as the same owner (same mock email -> same account) on a phone-sized viewport.
  await mPage.getByTestId("auth-email").fill(emailA);
  await mPage.getByTestId("auth-password").fill("route-check");
  await mPage.getByTestId("email-submit").click();
  await mPage.waitForURL(`${BASE}/trips/${tripId}`, { timeout: 20000 });
  await mPage.getByTestId("trip-title").waitFor({ timeout: 20000 });
  await mPage.getByTestId("open-booking").scrollIntoViewIfNeeded();
  await mPage.getByTestId("open-booking").click();
  await mPage.getByTestId("booking-dialog").waitFor();
  await mPage.getByTestId("booking-dialog").getByRole("heading", { name: "Request a booking" }).waitFor();
  const mOverflow = await mPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  const dialogBox = await mPage.getByTestId("booking-dialog").boundingBox();
  console.log("  mobile booking dialog overflow px:", mOverflow, "| box:", JSON.stringify(dialogBox));
  if (mOverflow > 1) throw new Error("Mobile booking dialog causes horizontal overflow: " + mOverflow);
  if (!dialogBox || dialogBox.x < -1 || dialogBox.x + dialogBox.width > 391) {
    throw new Error("Mobile booking dialog extends past the viewport: " + JSON.stringify(dialogBox));
  }
  await mPage.getByTestId("booking-submit").scrollIntoViewIfNeeded();
  await mPage.screenshot({ path: `${SHOTS}/phase5-booking-mobile.png`, fullPage: false });
  // Cancel from the mobile dialog.
  await mPage.getByTestId("booking-cancel").click();
  await mPage.getByTestId("booking-dialog").waitFor({ state: "detached" });
  if (mErrors.length) throw new Error("Mobile booking console errors: " + mErrors.join(" | "));
  await mobileCtx.close();
  step("mobile (390px): dialog fits the viewport, scrolls to submit, cancel closes, no console errors");

  if (uiErrors.length) throw new Error("Console errors during booking UI flow: " + uiErrors.join(" | "));
  console.log("PHASE 5 E2E PASSED");
} catch (error) {
  console.error("PHASE 5 E2E FAILED:", error.message);
  await page.screenshot({ path: `${SHOTS}/phase5-failure.png`, fullPage: true }).catch(() => {});
  console.error("console errors so far:", errors);
  process.exitCode = 1;
} finally {
  await browser.close();
}
