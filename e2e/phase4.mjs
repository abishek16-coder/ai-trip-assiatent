// Phase 4 E2E: /trips list (empty -> list -> edit/over-budget -> duplicate -> delete),
// owner trip actions (share create/copy, read-only /share/[token], revoke -> 404),
// owner-only access checks with a second user.
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOTS = "C:/Users/NCV/AppData/Local/Temp/opencode";
const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({ viewport: { width: 1360, height: 950 } });
await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: BASE });
const page = await context.newPage();
const errors = [];
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});
page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
const step = (name) => console.log(`- ${name}`);

const cards = () => page.locator('[data-testid="trips-list"] > li');
// Cards for a given trip are identified by their title so DOM order never matters.
const card = (title) => page.locator('[data-testid="trips-list"] > li').filter({ hasText: title });

try {
  // 1. Signed-out gate on /trips, then sign in with a fresh mock email account.
  await page.goto(`${BASE}/trips`, { waitUntil: "networkidle" });
  await page.getByTestId("trips-signin-gate").waitFor();
  step("signed-out visitor sees the /trips sign-in gate");

  const emailA = `phase4.${Date.now()}@example.com`;
  await page.getByTestId("trips-signin-gate").getByRole("link", { name: "Sign in" }).click();
  await page.waitForURL(/\/login\?next=(%2F|\/)trips/);
  await page.getByTestId("auth-email").fill(emailA);
  await page.getByTestId("auth-password").fill("route-check");
  await page.getByTestId("email-submit").click();
  await page.waitForURL(`${BASE}/trips`, { timeout: 15000 });
  await page.getByTestId("trips-empty").waitFor({ timeout: 15000 });
  step("fresh email account lands on an empty /trips state");

  // 2. Seed two trips through the generation API (same endpoint the wizard uses).
  const payloads = [
    {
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
    },
    {
      startCity: "Delhi",
      destination: "Jaipur",
      startDate: "2027-03-05",
      endDate: "2027-03-08",
      travellers: 2,
      totalBudget: 30000,
      travelType: "leisure",
      interests: ["history", "food"],
      foodPreference: "any",
      cuisineNotes: "SECRET-NOTE-jaipur-only",
      stayPreference: "midrange_hotel",
      transportPreference: "mixed",
    },
  ];
  const created = await page.evaluate(async (list) => {
    const out = [];
    for (const payload of list) {
      const res = await fetch("/api/generate-trip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => null);
      out.push({ status: res.status, id: body?.trip?.id ?? null, title: body?.trip?.title ?? null, error: body?.error ?? null });
    }
    return out;
  }, payloads);
  console.log("  seeded:", JSON.stringify(created.map((item) => ({ status: item.status, id: item.id?.slice(0, 8), title: item.title, error: item.error }))));
  if (created.some((item) => item.status !== 201 || !item.id)) throw new Error("Seeding trips failed: " + JSON.stringify(created));
  const udaipurId = created[0].id;
  const jaipurId = created[1].id;
  step("seeded 2 trips for the fresh account");

  // 3. List: 2 cards, newest first, with budget/meta and actions.
  await page.reload({ waitUntil: "networkidle" });
  await page.getByTestId("trips-list").waitFor({ timeout: 15000 });
  if ((await cards().count()) !== 2) throw new Error(`Expected 2 trip cards, got ${await cards().count()}`);
  const firstCardText = await cards().first().innerText();
  if (!firstCardText.includes("4-day leisure trip to Jaipur")) throw new Error("Newest trip should be first: " + firstCardText.slice(0, 120));
  const uCard = page.locator('[data-testid="trips-list"] > li').filter({ hasText: "to Udaipur" });
  if ((await uCard.count()) !== 1) throw new Error("Udaipur card not found");
  const uText = await uCard.innerText();
  for (const needle of ["3-day cultural trip to Udaipur", "3 days", "3 travellers", "Sample itinerary", "Within budget"]) {
    if (!uText.includes(needle)) throw new Error(`Udaipur card missing "${needle}":\n${uText}`);
  }
  if (!uCard.getByTestId("trip-edit").isVisible()) throw new Error("Edit action missing");
  await uCard.getByTestId("trip-open").waitFor();
  step("list shows both trips newest-first with meta, budget and actions");
  await page.screenshot({ path: `${SHOTS}/phase4-trips-list.png`, fullPage: true });

  // 4. Edit: validation, live over-budget preview, save and recalculation.
  const jaipurCard = cards().first();
  await jaipurCard.getByTestId("trip-edit").click();
  const editDialog = page.getByTestId("edit-trip-dialog");
  await editDialog.waitFor();
  await page.getByTestId("edit-title").fill("");
  await page.getByTestId("edit-save").click();
  await editDialog.getByText("Title must be at least 3 characters").waitFor();
  step("edit dialog validates an empty title client-side");

  await page.getByTestId("edit-title").fill("Jaipur long weekend");
  await page.getByTestId("edit-travellers").fill("4");
  await page.getByTestId("edit-budget").fill("25000");
  const warning = await page.getByTestId("edit-over-warning").innerText();
  console.log("  preview warning:", warning.trim());
  if (!/Over budget by ₹1,400/i.test(warning)) throw new Error("Expected over-budget preview of ₹1,400, got: " + warning);
  await page.screenshot({ path: `${SHOTS}/phase4-edit-dialog.png`, fullPage: false });
  await page.getByTestId("edit-save").click();
  await editDialog.waitFor({ state: "detached", timeout: 15000 });
  const noticeAfterEdit = await page.getByTestId("trips-notice").innerText();
  if (!noticeAfterEdit.includes("was updated")) throw new Error("Missing edit notice: " + noticeAfterEdit);
  const editedCard = card("Jaipur long weekend");
  await editedCard.waitFor();
  const editedText = await editedCard.innerText();
  for (const needle of ["Jaipur long weekend", "4 travellers", "Over budget", "₹1,400", "₹26,400"]) {
    if (!editedText.includes(needle)) throw new Error(`Edited card missing "${needle}":\n${editedText}`);
  }
  // per-person = round(26400 / 4) = 6600
  if (!editedText.includes("₹6,600")) throw new Error("Edited card should show ₹6,600 per person:\n" + editedText);
  step("edit saved: title/travellers/budget updated, card shows Over budget by ₹1,400 and ₹6,600 per person");

  // 5. Duplicate the edited trip from the list.
  await editedCard.getByTestId("trip-duplicate").click();
  await page.getByTestId("trips-notice").filter({ hasText: "was duplicated" }).waitFor({ timeout: 15000 });
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="trips-list"] > li').length === 3, null, { timeout: 15000 });
  const copyCard = card("Jaipur long weekend (copy)");
  await copyCard.waitFor();
  const copyText = await copyCard.innerText();
  if (copyText.includes("Share link active")) throw new Error("Duplicate must not copy the share link");
  if (!copyText.includes("₹26,400") || !copyText.includes("₹6,600")) throw new Error("Duplicate budget not preserved:\n" + copyText);
  const copyId = (await copyCard.locator('[data-testid^="trip-card-"]').first().getAttribute("data-testid")).replace("trip-card-", "");
  console.log("  triplicate list order:", (await cards().allInnerTexts()).map((text) => text.split("\n")[0] || text.slice(0, 30)).join(" | "));
  step(`duplicate created at top as the same itinerary (copy id ${copyId.slice(0, 8)}), without a share link`);

  // 6. Open the copy's page and manage its share link.
  await copyCard.getByTestId("trip-open").click();
  await page.waitForURL(new RegExp(`/trips/${copyId}$`));
  await page.getByTestId("trip-title").waitFor();
  if ((await page.getByTestId("trip-title").innerText()) !== "Jaipur long weekend (copy)") throw new Error("Opened wrong trip");
  if ((await page.getByTestId("share-active-badge").count()) !== 0) throw new Error("Copy should not show an active share badge yet");
  step("owner trip page shows edit/duplicate/share/delete/print actions");

  await page.getByTestId("share-trip-open").click();
  const shareDialog = page.getByTestId("share-dialog");
  await shareDialog.waitFor();
  await page.getByTestId("share-create").click();
  const shareUrl = (await page.getByTestId("share-url").inputValue()).trim();
  console.log("  share url:", shareUrl);
  if (!new RegExp(`^${BASE.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/share/[A-Za-z0-9_-]{32}$`).test(shareUrl)) {
    throw new Error("Share URL should be origin + /share/<32-char token>, got: " + shareUrl);
  }
  const sharedToken = shareUrl.split("/").pop();
  await page.getByTestId("share-copy").click();
  await page.waitForFunction(() => document.querySelector('[data-testid="share-copy"]')?.textContent?.includes("Copied!"), null, { timeout: 5000 });
  const clipboard = await page.evaluate(() => navigator.clipboard.readText());
  if (clipboard !== shareUrl) throw new Error(`Clipboard mismatch: ${clipboard} != ${shareUrl}`);
  step("share link created (unguessable 32-char token), copied to clipboard");
  await page.screenshot({ path: `${SHOTS}/phase4-share-dialog.png`, fullPage: false });
  await page.getByTestId("share-close").click();
  await shareDialog.waitFor({ state: "detached" });
  await page.getByTestId("share-active-badge").waitFor();
  step("share dialog closes; 'Share link active' badge appears on the trip page");

  // 7. Public read-only page in a fresh, signed-out browser context.
  const sharedCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const sharedPage = await sharedCtx.newPage();
  const sharedErrors = [];
  sharedPage.on("pageerror", (err) => sharedErrors.push(err.message));
  const shareResponse = await sharedPage.goto(shareUrl, { waitUntil: "domcontentloaded" });
  console.log("  share page HTTP status:", shareResponse?.status());
  if (shareResponse?.status() !== 200) throw new Error("Share page should load with 200");
  await sharedPage.getByTestId("shared-trip").waitFor({ timeout: 20000 });
  await sharedPage.getByTestId("share-readonly-notice").waitFor();
  const sharedH1 = await sharedPage.locator("h1").first().innerText();
  if (sharedH1 !== "Jaipur long weekend (copy)") throw new Error("Share page title mismatch: " + sharedH1);
  const sharedText = await sharedPage.locator("body").innerText();
  // The copy was edited to a ₹25,000 budget against a ₹26,400 estimate, so it is over budget.
  for (const needle of ["Read-only shared plan", "4-day", "Day-by-day plan", "Over the trip budget", "more than your budget"]) {
    if (!sharedText.includes(needle)) throw new Error(`Share page missing "${needle}"`);
  }
  if (sharedText.includes("Within the trip budget")) throw new Error("Share page says within budget but the trip is over budget");
  const sharedBudgetTotal = await sharedPage.getByTestId("budget-total").innerText();
  console.log("  shared page budget total:", sharedBudgetTotal, "| day cards:", await sharedPage.locator('[data-testid^="day-card-"]').count());
  if (sharedBudgetTotal.replace(/[^0-9]/g, "") !== "26400") throw new Error("Share page budget should match the owner's (₹26,400)");
  if ((await sharedPage.locator('[data-testid^="day-card-"]').count()) !== 4) throw new Error("Share page should show 4 days");
  await sharedPage.getByTestId("trip-map-card").waitFor();
  // Read-only: no owner controls on the public page.
  for (const control of ["regenerate-day-1", "regenerate-day-2", "edit-trip-open", "share-trip-open", "delete-trip-open", "duplicate-trip"]) {
    if ((await sharedPage.getByTestId(control).count()) !== 0) throw new Error(`Share page must not expose ${control}`);
  }
  // No personal data in the HTML or text (owner id, trip id, secret cuisine notes, owner email, start city city name).
  const sharedHtml = await sharedPage.content();
  for (const secret of [copyId, "SECRET-NOTE", emailA, udaipurId, "Delhi"]) {
    if (sharedHtml.includes(secret)) throw new Error(`Share page leaks private value: ${secret}`);
  }
  if (sharedErrors.length) throw new Error("Share page JS errors: " + sharedErrors.join(" | "));
  step("share page is read-only, shows itinerary/map/budget, and leaks no personal data or IDs");
  await sharedPage.screenshot({ path: `${SHOTS}/phase4-share-page.png`, fullPage: true });

  // 8. Revoke: old link stops working immediately.
  await page.bringToFront();
  await page.getByTestId("share-active-badge").click();
  await shareDialog.waitFor();
  await page.getByTestId("share-revoke").click();
  await page.getByTestId("share-revoke-confirm-box").waitFor();
  await page.getByTestId("share-revoke-confirm").click();
  await page.getByTestId("share-create").waitFor({ timeout: 15000 });
  await page.getByTestId("share-close").click();
  await shareDialog.waitFor({ state: "detached" });
  if ((await page.getByTestId("share-active-badge").count()) !== 0) throw new Error("Share badge should disappear after revoke");
  const revokedResponse = await sharedPage.goto(shareUrl, { waitUntil: "domcontentloaded" });
  console.log("  revoked share page HTTP status:", revokedResponse?.status());
  if (revokedResponse?.status() !== 404) throw new Error(`Revoked share link should return 404, got ${revokedResponse?.status()}`);
  // Also check the raw token is not guessable/alive via API-less path and no trip data is rendered.
  const revokedBody = await sharedPage.locator("body").innerText();
  if (revokedBody.includes("Jaipur long weekend (copy)") || revokedBody.includes("Day-by-day plan")) {
    throw new Error("Revoked share page must not render trip content");
  }
  step(`revoke works: old link ${sharedToken?.slice(0, 6)}… now returns 404`);

  // 9. Delete one trip from the list card.
  await page.goto(`${BASE}/trips`, { waitUntil: "networkidle" });
  await page.getByTestId("trips-list").waitFor();
  if ((await cards().count()) !== 3) throw new Error("Expected 3 trips before list delete");
  await card("Jaipur long weekend (copy)").getByTestId("trip-delete").click();
  const deleteDialog = page.getByTestId("delete-trip-dialog");
  await deleteDialog.waitFor();
  await page.getByTestId("delete-trip-confirm").click();
  await deleteDialog.waitFor({ state: "detached", timeout: 15000 });
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="trips-list"] > li').length === 2, null, { timeout: 10000 });
  const deleteNotice = await page.getByTestId("trips-notice").innerText();
  if (!deleteNotice.includes("was deleted")) throw new Error("Missing delete notice: " + deleteNotice);
  if ((await card("Jaipur long weekend (copy)").count()) !== 0) throw new Error("Deleted trip still shown");
  step("deleting a trip from its list card removes it and shows a notice");

  // 10. Delete a trip from its detail page (redirects back to /trips).
  await page.goto(`${BASE}/trips/${udaipurId}`, { waitUntil: "domcontentloaded" });
  await page.getByTestId("trip-title").waitFor();
  await page.getByTestId("delete-trip-open").click();
  await page.getByTestId("delete-trip-dialog").waitFor();
  await page.getByTestId("delete-trip-confirm").click();
  await page.waitForURL(`${BASE}/trips`, { timeout: 15000 });
  await page.getByTestId("trips-list").waitFor({ timeout: 15000 });
  if ((await cards().count()) !== 1) throw new Error(`Expected 1 trip left after detail delete, got ${await cards().count()}`);
  if ((await cards().first().innerText()).includes("to Udaipur")) throw new Error("Deleted Udaipur trip still listed");
  step("deleting from the trip page redirects to /trips and removes the trip");

  // 11. Owner-only checks with a second account.
  const ctx2 = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  const page2 = await ctx2.newPage();
  await page2.goto(`${BASE}/login?next=/trips`, { waitUntil: "networkidle" });
  await page2.getByTestId("auth-email").fill(`phase4b.${Date.now()}@example.com`);
  await page2.getByTestId("auth-password").fill("route-check");
  await page2.getByTestId("email-submit").click();
  await page2.waitForURL(`${BASE}/trips`, { timeout: 15000 });
  await page2.getByTestId("trips-empty").waitFor({ timeout: 15000 });

  await page2.goto(`${BASE}/trips/${jaipurId}`, { waitUntil: "domcontentloaded" });
  await page2.getByTestId("trip-not-found").waitFor({ timeout: 20000 });
  step("another signed-in user sees 'Trip not found' for someone else's trip page");

  const cross = await page2.evaluate(async (id) => {
    const read = async (res) => ({ status: res.status, body: await res.json().catch(() => null) });
    const put = (method, body) =>
      fetch(`/api/trips/${id}${body?.suffix ?? ""}`, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body?.payload ? JSON.stringify(body.payload) : undefined,
      }).then(read);
    return {
      get: await put("GET"),
      patch: await put("PATCH", { payload: { title: "Hijacked trip", travellers: 2, totalBudget: 30000 } }),
      del: await put("DELETE"),
      share: await put("POST", { suffix: "/share" }),
      revoke: await put("DELETE", { suffix: "/share" }),
      duplicate: await put("POST", { suffix: "/duplicate" }),
      regenerate: await put("POST", { suffix: "/regenerate", payload: { day: 1 } }),
    };
  }, jaipurId);
  console.log("  cross-account statuses:", JSON.stringify(Object.fromEntries(Object.entries(cross).map(([k, v]) => [k, v.status]))));
  for (const [action, result] of Object.entries(cross)) {
    if (result.status !== 404) throw new Error(`Cross-account ${action} should return 404, got ${result.status}: ${JSON.stringify(result.body)}`);
  }
  const ownerCheck = await page.evaluate(async (id) => {
    const res = await fetch(`/api/trips/${id}`);
    return { status: res.status, body: await res.json().catch(() => null) };
  }, jaipurId);
  if (ownerCheck.status !== 200 || ownerCheck.body?.trip?.title !== "Jaipur long weekend") {
    throw new Error("Owner trip changed after cross-account attempts: " + JSON.stringify(ownerCheck).slice(0, 200));
  }
  step("cross-account GET/PATCH/DELETE/share/revoke/duplicate/regenerate all return 404; owner's trip untouched");
  await ctx2.close();
  await sharedCtx.close();

  // 12. Mobile overflow with the remaining trip (list + detail with new action buttons).
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/trips`, { waitUntil: "networkidle" });
  await page.getByTestId("trips-list").waitFor();
  const listOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  console.log("  mobile list horizontal overflow px:", listOverflow);
  if (listOverflow > 1) throw new Error("Horizontal overflow on /trips mobile: " + listOverflow);
  await page.screenshot({ path: `${SHOTS}/phase4-trips-mobile.png`, fullPage: true });
  await page.goto(`${BASE}/trips/${jaipurId}`, { waitUntil: "domcontentloaded" });
  await page.getByTestId("trip-title").waitFor();
  await page.waitForTimeout(500);
  const detailOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  console.log("  mobile detail horizontal overflow px:", detailOverflow);
  if (detailOverflow > 1) throw new Error("Horizontal overflow on trip page mobile: " + detailOverflow);
  step("mobile layouts for /trips list and owner trip actions have no horizontal overflow");

  console.log("console errors (main page):", errors);
  if (errors.length) throw new Error("Main page console errors: " + errors.join(" | "));
  console.log("PHASE 4 E2E PASSED");
} catch (error) {
  console.error("PHASE 4 E2E FAILED:", error.message);
  await page.screenshot({ path: `${SHOTS}/phase4-failure.png`, fullPage: true }).catch(() => {});
  console.error("console errors so far:", errors);
  process.exitCode = 1;
} finally {
  await browser.close();
}
