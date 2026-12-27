import { test, expect } from "@playwright/test";
import { exposureFixture } from "./exposure.fixture";
import { analysisContext, analysisFees, analysisCompositions } from "../fixtures/premium-analysis.mts";

for (const width of [320, 390, 768, 1440]) {
  test(`six analysis views keep readable navigation and reachable controls at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    const { errors } = await exposureFixture(page);
    const { CONTRIBUTION_DEMO } = await import("@folioma/core");
    await page.route("**/api/premium-analysis**", route => route.fulfill({ json: route.request().url().endsWith("/fees") ? { fees: analysisFees } : analysisContext }));
    await page.route("**/api/contribution-plans/*", route => route.fulfill({ json: CONTRIBUTION_DEMO }));
    await page.route("**/api/etf-compositions", route => route.fulfill({ json: { compositions: analysisCompositions } }));
    await page.goto("/dashboard?view=etf");
    const nav = page.getByRole("navigation", { name: "Affichage de la répartition" });
    const capture = async (name: string, selector: string) => {
      await expect(page.locator(selector)).toBeVisible();
      await page.locator(".dashboard-main, .allocation-dashboard, .pa-view, .ce-view, .cp-view").evaluateAll(elements => elements.forEach(element => element.scrollTo(0, 0)));
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const overflow = await page.locator(selector).evaluate(element => {
        const right = element.getBoundingClientRect().right;
        return { width: element.clientWidth, contentWidth: element.scrollWidth, children: [...element.querySelectorAll("*")].filter(child => (child.clientWidth > 0 && child.scrollWidth > child.clientWidth + 1) || child.getBoundingClientRect().right > right + 1).map(child => ({ tag: child.tagName, class: child.className, width: child.clientWidth, content: child.scrollWidth, text: child.textContent?.slice(0, 120) })) };
      });
      expect(overflow.contentWidth, `${name} fits its viewport: ${JSON.stringify(overflow)}`).toBeLessThanOrEqual(overflow.width + 1);
      // A horizontal tab strip must scroll, not shrink labels until they overlap.
      expect(await nav.locator("button").evaluateAll(buttons => buttons.every(button => button.scrollWidth <= button.clientWidth + 1))).toBe(true);
      await expect(nav.locator('[aria-pressed="true"]')).toBeInViewport();
      if (info.project.name === "chromium") await page.screenshot({ path: `.context/analysis-design-${name}-${width}.png`, fullPage: true });
    };
    await expect(page.locator(".pa-fee-total")).toContainText("2,75");
    await capture("fees", ".pa-view");
    await expect(page.locator(".pa-fee-total>strong")).toBeInViewport();
    const scope = page.locator(".pa-scope>summary");
    await scope.focus(); await page.keyboard.press("Enter");
    await page.getByLabel("Compte-titres", { exact: true }).check();
    await scope.focus(); await page.keyboard.press("Enter");
    await expect(scope).toContainText("2 portefeuilles sélectionnés");
    await expect(page.getByLabel("Compte-titres", { exact: true })).not.toBeVisible();
    await page.getByRole("button", { name: "Tester un ETF", exact: true }).click();
    await page.getByLabel("ETF à tester", { exact: true }).selectOption("IE00B4L5Y983");
    await expect(page.locator(".pa-answer")).toContainText("500,00");
    await capture("simulation", ".pa-view");
    await page.getByRole("button", { name: "Vue consolidée", exact: true }).click();
    await expect(page.locator(".pa-metrics")).toContainText("1 700,00");
    await capture("consolidation", ".pa-view");
    await nav.getByRole("button", { name: "Prochain versement", exact: true }).click();
    await expect(page.locator(".cp-hero")).toContainText("300,00");
    await capture("contribution", ".cp-view");
    await nav.getByRole("button", { name: "Entreprises", exact: true }).click();
    await expect(page.locator(".ce-list")).toBeVisible();
    await capture("companies", ".ce-view");
    await nav.getByRole("button", { name: "Vue d’ensemble", exact: true }).click();
    await expect(page.locator(".allocation-stat-primary")).toContainText("1 600,00");
    await capture("overview", ".allocation-dashboard");
    expect(errors).toEqual([]);
  });
}
