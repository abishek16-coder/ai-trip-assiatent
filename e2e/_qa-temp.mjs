import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://localhost:3001";
const SHOTS = "C:/Users/NCV/AppData/Local/Temp/opencode";
const browser = await chromium.launch({ channel: "chrome" });

async function scrollThrough(page) {
  const height = await page.evaluate(() => document.body.scrollHeight);
  for (let y = 0; y < height; y += 500) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(180);
  }
  await page.waitForTimeout(900);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
}

// Desktop light
{
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(2800);
  console.log("desktop canvases:", await page.locator("canvas").count());
  await page.screenshot({ path: `${SHOTS}/qa-landing-hero.png` });
  await scrollThrough(page);
  await page.screenshot({ path: `${SHOTS}/qa-landing-full.png`, fullPage: true });
  // dark mode after scroll
  await page.getByTestId("theme-toggle").click();
  await page.waitForTimeout(900);
  await scrollThrough(page);
  await page.screenshot({ path: `${SHOTS}/qa-landing-dark-hero.png` });
  await page.screenshot({ path: `${SHOTS}/qa-landing-dark-full.png`, fullPage: true });
  await ctx.close();
}

// Mobile 390 light
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${SHOTS}/qa-landing-mobile-hero.png` });
  await scrollThrough(page);
  await page.screenshot({ path: `${SHOTS}/qa-landing-mobile-full.png`, fullPage: true });
  await ctx.close();
}

await browser.close();
