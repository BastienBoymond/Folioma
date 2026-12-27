import { navigateDashboard } from "./navigation";
import { test, expect } from "@playwright/test";
import { exposureFixture } from "./exposure.fixture";

// EasyList cosmetic filters that matched the overview's former class names.
// Keep these rules local so the regression test never depends on a filter download.
// https://github.com/easylist/easylist/blob/master/easylist/easylist_general_hide.txt
const allocationAdFilters = `
  .ad-bottom, .ad-content, .ad-grid, .ad-group, .ad-header,
  .ad-notice, .ad-panel, .ad-table, .ad-top { display: none !important; }
`;

for (const width of [1440, 390]) {
  test(`allocation remains visible and interactive with ad filters at ${width}px`, async ({ page }) => {
    const { errors } = await exposureFixture(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/dashboard");
    await page.addStyleTag({ content: allocationAdFilters });
    await navigateDashboard(page, "Répartition");

    const overview = page.getByRole("button", { name: "Vue d’ensemble", exact: true });
    await expect(overview).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("heading", { name: "Répartition du portefeuille", exact: true })).toBeVisible();

    const metrics = page.getByRole("region", { name: "Vue d’ensemble de la répartition", exact: true });
    await expect(metrics).toBeVisible();
    await expect(metrics).toContainText(/1\s600,00/);
    await expect(metrics.getByText("Nombre de positions", { exact: true })).toBeVisible();
    await expect(metrics.getByText("62,5 %", { exact: true })).toBeVisible();
    await expect(metrics.getByText("100,0 %", { exact: true })).toBeVisible();

    for (const name of ["Catégories d’actifs", "Secteurs", "Pays", "Devises de cotation"]) {
      await page.getByRole("navigation", { name: "Répartir mes placements par" }).getByRole("button", { name, exact: true }).click();
      const breakdown = page.getByRole("region", { name, exact: true });
      await expect(breakdown).toBeVisible();
      await expect(breakdown.getByRole("button").first()).toBeVisible();
    }
    await page.getByRole("navigation", { name: "Répartir mes placements par" }).getByRole("button", { name: "Catégories d’actifs", exact: true }).click();
    await expect(page.getByRole("img", { name: "Répartition par catégorie ; sélection disponible dans la légende" })).toBeVisible();

    const positions = page.getByRole("region", { name: "Détail des positions", exact: true });
    const rows = positions.locator("tbody tr");
    await expect(rows).toHaveCount(3);
    const funds = page.getByRole("region", { name: "Catégories d’actifs", exact: true })
      .getByRole("button", { name: /^Fonds \/ ETF/ });
    await funds.click();
    await expect(funds).toHaveAttribute("aria-pressed", "true");
    await expect(rows).toHaveCount(2);
    await expect(rows.filter({ hasText: "Apple" })).toHaveCount(0);

    await positions.getByRole("heading", { name: "Détail des positions", exact: true }).scrollIntoViewIfNeeded();
    await expect(positions.getByRole("heading", { name: "Détail des positions", exact: true })).toBeInViewport();
    await expect(positions.getByRole("table")).toBeVisible();
    await positions.getByRole("button", { name: "Toutes les positions", exact: true }).click();
    await expect(rows).toHaveCount(3);
    await expect(funds).toHaveAttribute("aria-pressed", "false");

    const top = page.getByRole("heading", { name: "5 principales positions", exact: true });
    await top.scrollIntoViewIfNeeded();
    await expect(top).toBeInViewport();
    if (width < 1024) expect(await page.locator(".dashboard-main").evaluate(element => element.scrollTop)).toBeGreaterThan(0);
    expect(await page.locator(".allocation-dashboard").evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);

    await page.getByRole("button", { name: "Entreprises", exact: true }).click();
    await expect(page.getByRole("region", { name: "Entreprises du portefeuille", exact: true })).toBeVisible();
    await overview.click();
    await expect(page.getByRole("heading", { name: "Répartition du portefeuille", exact: true })).toBeVisible();
    await expect(rows).toHaveCount(3);
    await page.screenshot({ path: `.context/allocation-ad-filters-${width}.png`, fullPage: true });
    expect(errors).toEqual([]);
  });
}
