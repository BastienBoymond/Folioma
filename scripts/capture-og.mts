import { chromium } from "@playwright/test";

// Renders the dev-only /fr/og route and saves the Open Graph image used by index.html.
const base = process.env.VITRINE_URL ?? "http://127.0.0.1:3104";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.goto(`${base}/fr/og`, { waitUntil: "networkidle" });
await page.waitForSelector("[data-og-ready]");
await page.waitForTimeout(500);
await page.screenshot({ path: "apps/site-vitrine/public/og.jpg", type: "jpeg", quality: 90, clip: { x: 0, y: 0, width: 1200, height: 630 } });
await browser.close();
console.log("apps/site-vitrine/public/og.jpg written");
