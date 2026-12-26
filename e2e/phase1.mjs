// Phase 1 smoke test: landing page renders, theme toggle works, no console errors.
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
const page = await context.newPage();
const errors = [];
page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));

let response;
for (let i = 0; i < 20; i++) {
  try {
    response = await page.goto(BASE, { waitUntil: "networkidle", timeout: 8000 });
    break;
  } catch {
    await page.waitForTimeout(1000);
  }
}
if (!response) throw new Error("Server did not respond");
console.log("status:", response.status());
console.log("title:", await page.title());
console.log("h1:", (await page.locator("h1").innerText()).replace(/\n/g, " | "));
console.log("mode banner visible:", await page.getByTestId("mode-banner").isVisible());
await page.screenshot({ path: "C:/Users/NCV/AppData/Local/Temp/opencode/landing-light.png", fullPage: true });

const htmlBefore = await page.evaluate(() => document.documentElement.className);
await page.getByTestId("theme-toggle").click();
const isDark = await page.evaluate(() => document.documentElement.classList.contains("dark"));
console.log("theme toggled to dark:", isDark, "(before class:", htmlBefore + ")");
await page.screenshot({ path: "C:/Users/NCV/AppData/Local/Temp/opencode/landing-dark.png", fullPage: true });

// Mobile check
const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
const mpage = await mobile.newPage();
await mpage.goto(BASE, { waitUntil: "networkidle" });
const overflow = await mpage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
console.log("mobile horizontal overflow px:", overflow);
await mpage.screenshot({ path: "C:/Users/NCV/AppData/Local/Temp/opencode/landing-mobile.png", fullPage: true });

console.log("console errors:", errors);
await browser.close();
if (errors.length) process.exitCode = 1;
