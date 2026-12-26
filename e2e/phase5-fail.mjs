// Phase 5 (failure path) E2E: run against a server started with MOCK_MODE=true
// and MOCK_EMAIL_FAIL=true. A booking whose notification email fails must be
// KEPT, marked status "email_failed" / emailStatus "failed" with the error,
// and the traveller must still see the reference ID + a clear warning.
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOTS = "C:/Users/NCV/AppData/Local/Temp/opencode";
const REF_RE = /^RW-[A-HJ-NP-Z2-9]{8}$/;
const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
const errors = [];
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});
page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
const step = (name) => console.log(`- ${name}`);

try {
  // Fresh mock account.
  await page.goto(`${BASE}/login?next=/trips`, { waitUntil: "networkidle" });
  await page.getByTestId("auth-email").fill(`phase5fail.${Date.now()}@example.com`);
  await page.getByTestId("auth-password").fill("route-check");
  await page.getByTestId("email-submit").click();
  await page.waitForURL(`${BASE}/trips`, { timeout: 15000 });
  await page.getByTestId("trips-empty").waitFor({ timeout: 15000 });

  // Seed a trip.
  const seed = await page.evaluate(async () => {
    const res = await fetch("/api/generate-trip", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        startCity: "Delhi",
        destination: "Jaipur",
        startDate: "2027-03-05",
        endDate: "2027-03-07",
        travellers: 2,
        totalBudget: 30000,
        travelType: "leisure",
        interests: ["history", "food"],
        foodPreference: "any",
        stayPreference: "midrange_hotel",
        transportPreference: "mixed",
      }),
    });
    const body = await res.json().catch(() => null);
    return { status: res.status, id: body?.trip?.id ?? null, error: body?.error ?? null };
  });
  if (seed.status !== 201 || !seed.id) throw new Error("Seed failed: " + JSON.stringify(seed));
  const tripId = seed.id;
  step("signed in with a fresh account and seeded a 3-day Jaipur trip");

  // UI: submit a valid booking request while email delivery is forced to fail.
  await page.goto(`${BASE}/trips/${tripId}`, { waitUntil: "domcontentloaded" });
  await page.getByTestId("trip-title").waitFor({ timeout: 20000 });
  await page.getByTestId("open-booking").click();
  const dialog = page.getByTestId("booking-dialog");
  await dialog.waitFor();
  await page.getByTestId("booking-phone").fill("+91 90000 12345");
  await page.getByTestId("booking-notes").fill("Please confirm availability for these dates.");
  await page.getByTestId("booking-consent").check();
  await page.getByTestId("booking-submit").click();
  await page.getByTestId("booking-success").waitFor({ timeout: 15000 });

  const reference = (await page.getByTestId("booking-reference").innerText()).trim();
  if (!REF_RE.test(reference)) throw new Error("Reference ID format unexpected: " + reference);
  const warningBox = page.getByTestId("booking-email-warning");
  await warningBox.waitFor();
  const warningText = await warningBox.innerText();
  if (!/Email not delivered/i.test(warningText) || !/request kept/i.test(warningText)) {
    throw new Error("Failure warning text unexpected: " + warningText);
  }
  const successText = await page.getByTestId("booking-success").innerText();
  if (!successText.includes(reference)) throw new Error("Success view must show the reference even when email fails");
  if ((await page.getByTestId("booking-email-mock-note").count()) !== 0) {
    throw new Error("Failure view must not show the mock success note");
  }
  if ((await page.getByTestId("booking-email-sent-note").count()) !== 0) {
    throw new Error("Failure view must not claim the email was sent");
  }
  await page.screenshot({ path: `${SHOTS}/phase5-email-failed-dialog.png`, fullPage: false });
  step(`email failure in dialog: reference ${reference} still shown with "request kept" warning`);

  // Closing shows an alert-style trip notice with the reference.
  await page.getByTestId("booking-done").click();
  await dialog.waitFor({ state: "detached" });
  const notice = page.getByTestId("trip-notice");
  await notice.waitFor();
  const noticeText = await notice.innerText();
  const noticeRole = await notice.getAttribute("role");
  if (noticeRole !== "alert") throw new Error("Email-failed trip notice should be role=alert, got " + noticeRole);
  if (!noticeText.includes(reference) || !/could not be sent automatically/i.test(noticeText)) {
    throw new Error("Trip notice missing failure details: " + noticeText);
  }
  step("trip notice is an alert containing the reference and the delivery failure explanation");

  // API: response is still 201, booking kept, status email_failed / failed, error recorded.
  const api = await page.evaluate(async (id) => {
    const res = await fetch(`/api/trips/${id}/booking`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Meera Shah",
        phone: "+91 91234 56789",
        email: "meera@example.com",
        travellers: 2,
        preferredDates: "5-7 Mar 2027",
        notes: "API failure-path check",
        consent: true,
      }),
    });
    return { status: res.status, body: await res.json().catch(() => null) };
  }, tripId);
  console.log("  API status:", api.status, "| booking.status:", api.body?.booking?.status, "| emailStatus:", api.body?.booking?.emailStatus, "| emailError:", api.body?.booking?.emailError);
  if (api.status !== 201) throw new Error("Email failure must still return 201 with the saved booking, got " + api.status);
  const b = api.body?.booking;
  if (!b || !REF_RE.test(b.referenceId) || b.referenceId === reference) throw new Error("Expected a new distinct booking with reference");
  if (b.status !== "email_failed") throw new Error("Expected status email_failed, got " + b.status);
  if (b.emailStatus !== "failed") throw new Error("Expected emailStatus failed, got " + b.emailStatus);
  if (typeof b.emailError !== "string" || !/Simulated email failure/i.test(b.emailError)) {
    throw new Error("Expected emailError to record the simulated failure, got " + JSON.stringify(b.emailError));
  }
  if (typeof api.body?.emailWarning !== "string" || !/reference ID/i.test(api.body.emailWarning)) {
    throw new Error("Expected emailWarning telling the traveller to keep the reference ID");
  }
  if (b.email !== "meera@example.com" || b.tripId !== tripId || b.consent !== true) {
    throw new Error("Saved booking fields look wrong: " + JSON.stringify(b));
  }
  step("API returns 201 with booking kept as email_failed / emailStatus failed, error + warning recorded");

  if (errors.length) throw new Error("Console errors during booking failure flow: " + errors.join(" | "));
  console.log("PHASE 5 EMAIL-FAILURE E2E PASSED");
} catch (error) {
  console.error("PHASE 5 EMAIL-FAILURE E2E FAILED:", error.message);
  await page.screenshot({ path: `${SHOTS}/phase5-fail-failure.png`, fullPage: true }).catch(() => {});
  console.error("console errors so far:", errors);
  process.exitCode = 1;
} finally {
  await browser.close();
}
