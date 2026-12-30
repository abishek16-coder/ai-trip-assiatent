import { chromium } from "@playwright/test";

const BASE = "http://localhost:3000";
const SHOTS = "C:/Users/NCV/AppData/Local/Temp/opencode";
const browser = await chromium.launch({ channel: "chrome" });

const routes = [
  ["home", "/"],
  ["login", "/login"],
  ["signup", "/login?mode=signup"],
  ["forgot", "/login?mode=reset"],
  ["plan", "/plan"],
  ["trips", "/trips"],
  ["reset-password", "/reset-password"],
  ["share-bad", "/share/not-a-real-token"],
  ["trip-bad", "/trips/nonexistent-trip"],
  ["404", "/this-page-does-not-exist"],
];

const viewports = [
  ["desktop", { width: 1360, height: 900 }],
  ["mobile", { width: 390, height: 844 }],
];

const report = [];

for (const [vpName, viewport] of viewports) {
  for (const [name, route] of routes) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    const errors = [];
    const failed = [];
    page.on("console", (m) => {
      if (m.type() === "error") {
        const t = m.text();
        // Ignore noisy hydration diffs caused by browser extensions injecting styles.
        if (!/hydrated but some attributes/i.test(t)) errors.push(t.slice(0, 240));
      }
    });
    page.on("pageerror", (e) => errors.push(`PAGEERROR: ${e.message}`));
    page.on("requestfailed", (r) => failed.push(`${r.url().slice(0, 120)} :: ${r.failure()?.errorText}`));

    let status = null;
    try {
      const res = await page.goto(`${BASE}${route}`, { waitUntil: "domcontentloaded", timeout: 30000 });
      status = res?.status() ?? null;
      // Skip intro if present
      const intro = page.getByTestId("landing-intro");
      if (await intro.count()) {
        await page.waitForTimeout(3200);
      }
      await page.waitForLoadState("networkidle").catch(() => {});
      await page.waitForTimeout(700);
      const info = await page.evaluate(() => {
        const overflow = document.documentElement.scrollWidth - window.innerWidth;
        const h1 = document.querySelector("h1")?.textContent?.trim().slice(0, 80) ?? null;
        const title = document.title;
        const wide = [];
        if (overflow > 1) {
          for (const el of Array.from(document.querySelectorAll("body *"))) {
            const r = el.getBoundingClientRect();
            if (r.right > window.innerWidth + 1 && r.width > 0 && r.height > 0) {
              wide.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 50)} right=${Math.round(r.right)}`);
              if (wide.length >= 5) break;
            }
          }
        }
        return { overflow, h1, title, wide };
      });
      await page.screenshot({ path: `${SHOTS}/audit-${vpName}-${name}.png`, fullPage: false });
      report.push({ vpName, name, route, status, ...info, errors, failed });
    } catch (e) {
      report.push({ vpName, name, route, status, fatal: String(e).slice(0, 200), errors, failed });
    }
    await context.close();
  }
}

for (const r of report) {
  const flags = [];
  if (r.status && r.status >= 400 && r.name !== "share-bad" && r.name !== "trip-bad" && r.name !== "404") flags.push(`HTTP ${r.status}`);
  if (r.overflow > 1) flags.push(`H-OVERFLOW ${r.overflow}px [${r.wide?.join("; ")}]`);
  if (r.errors?.length) flags.push(`ERRORS ${JSON.stringify(r.errors)}`);
  if (r.failed?.length) flags.push(`FAILED ${JSON.stringify(r.failed)}`);
  if (r.fatal) flags.push(`FATAL ${r.fatal}`);
  console.log(`${r.vpName}/${r.name} status=${r.status} h1=${JSON.stringify(r.h1)} ${flags.length ? "==> " + flags.join(" | ") : "OK"}`);
}

await browser.close();
