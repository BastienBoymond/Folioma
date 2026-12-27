import { test, expect } from "@playwright/test";
import { MARKETING_ROUTES } from "../../libs/core/src/marketing-routes";

test("every public response contains its own complete content and metadata", async ({ request }) => {
  const titles = new Set<string>();
  const headings = new Set<string>();
  for (const route of MARKETING_ROUTES) for (const locale of ["fr", "en"] as const) {
    const path = route[locale];
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    const html = await response.text();
    expect(html).toContain(`<html lang="${locale}">`);
    expect(html).toMatch(/<h1[ >]/);
    const heading = html.match(/<h1[^>]*>(.*?)<\/h1>/s)![1];
    expect(headings.has(heading), path).toBe(false); headings.add(heading);
    expect(html).not.toContain('aria-busy="true"');
    expect(html).not.toContain("<!--page-html-->");
    expect(html).toContain(`<link rel="canonical" href="https://folioma.com${path}"`);
    expect(html).toContain(`<meta property="og:url" content="https://folioma.com${path}"`);
    expect(html).toContain(`hreflang="fr" href="https://folioma.com${route.fr}"`);
    expect(html).toContain(`hreflang="en" href="https://folioma.com${route.en}"`);
    expect(html).toContain(`hreflang="x-default" href="https://folioma.com${route.fr}"`);
    const title = html.match(/<title>(.*?)<\/title>/)![1];
    expect(titles.has(title), title).toBe(false); titles.add(title);
    const scripts = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)];
    expect(scripts.length).toBeGreaterThan(0);
    for (const script of scripts) expect(() => JSON.parse(script[1])).not.toThrow();
    if (["pea", "import", "assistants"].includes(route.page)) {
      expect(html).toContain('dateTime="2026-12-03"');
      expect(html).toContain("FAQPage");
      expect(html).toContain("<details");
      expect(html).toContain(route.page === "assistants" ? 'href="https://app.folioma.com/pricing"' : 'href="https://app.folioma.com/register"');
    }
  }
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect([...sitemap.matchAll(/<loc>/g)]).toHaveLength(16);
  for (const route of MARKETING_ROUTES) for (const locale of ["fr", "en"] as const) expect(sitemap).toContain(`<loc>https://folioma.com${route[locale]}</loc>`);
  expect(sitemap).not.toContain("/404");
  expect(await (await request.get("/robots.txt")).text()).toContain("Allow: /");
});

test("redirects preserve attribution and missing pages return a real 404", async ({ request }) => {
  for (const [from, to] of [["/", "/fr"], ["/index.html", "/fr"], ["/fr/", "/fr"], ["/en/features.html", "/en/features"], ["/fr/portefeuille-chatgpt-claude/", "/fr/portefeuille-chatgpt-claude"]]) {
    const response = await request.get(`${from}?utm_source=chatgpt.com&utm_campaign=test`, { maxRedirects: 0 });
    expect(response.status()).toBe(301);
    const destination = new URL(response.headers().location, response.url());
    expect(destination.pathname).toBe(to);
    expect(destination.searchParams.get("utm_source")).toBe("chatgpt.com");
    expect(destination.searchParams.get("utm_campaign")).toBe("test");
  }
  for (const path of ["/missing", "/fr/guide/extra", "/llms.txt", "/assets/missing.js"]) {
    const response = await request.get(path);
    expect(response.status()).toBe(404);
    expect(await response.text()).toContain("Page introuvable");
    expect(await response.text()).toContain('content="noindex, follow"');
  }
});

for (const javaScriptEnabled of [false, true]) for (const width of [320, 1440]) {
  test.describe(`static content ${javaScriptEnabled ? "with" : "without"} JavaScript at ${width}px`, () => {
    test.use({ javaScriptEnabled, viewport: { width, height: 900 } });
    test("guides, FAQ, navigation and conversion links work", async ({ page, browserName }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
      // Keep local checks from sending any collection or navigation to production.
      await page.route(/https:\/\/(api|app)\.folioma\.com\//, (route) => route.abort());
      for (const path of MARKETING_ROUTES.flatMap(({ fr, en }) => [fr, en])) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await expect(page.locator('footer a[data-cta="footer"]')).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        if (path === "/fr" || path === "/en") {
          await expect(page.locator(".bento__delta")).toHaveCSS("opacity", "1");
          await expect(page.locator(".bento__chart svg")).toBeVisible();
        }
        const question = page.locator("details summary").first();
        if (await question.count()) {
          await question.click();
          await expect(page.locator("details[open]").first().locator(".accordion__panel")).toBeVisible();
        }
      }
      await page.goto("/fr/suivi-portefeuille-pea-etf");
      const next = page.locator('.guide-links a[href="/fr/portefeuille-chatgpt-claude"]');
      await next.click();
      await expect(page).toHaveURL(/\/fr\/portefeuille-chatgpt-claude$/);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://folioma.com/fr/portefeuille-chatgpt-claude");
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", "https://folioma.com/fr/portefeuille-chatgpt-claude");
      await expect(page.locator('a[data-cta="pricing_premium"]').first()).toHaveAttribute("href", "https://app.folioma.com/pricing");
      await expect(page.locator('a[data-cta="page_cta"]').first()).toHaveAttribute("href", "https://app.folioma.com/register");
      await page.getByRole("link", { name: "English", exact: true }).last().click();
      await expect(page).toHaveURL(/\/en\/chatgpt-claude-portfolio$/);
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Connect your portfolio to ChatGPT or Claude");
      await page.goBack();
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://folioma.com/fr/portefeuille-chatgpt-claude");
      const buttonsFit = await page.locator(".acquisition .btn").evaluateAll((buttons) => buttons.every((button) => {
        const box = button.getBoundingClientRect();
        const parent = button.parentElement!.getBoundingClientRect();
        return box.left >= parent.left - 1 && box.right <= parent.right + 1 && box.right <= innerWidth;
      }));
      expect(buttonsFit).toBe(true);
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      await page.screenshot({ path: `.context/acquisition-${browserName}-${width}-${javaScriptEnabled ? "js" : "no-js"}.png`, fullPage: true, animations: "disabled" });
      expect(errors).toEqual([]);
    });
  });
}
