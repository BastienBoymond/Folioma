import { navigateDashboard } from "./navigation";
import { test, expect } from "@playwright/test";
import { checkCompanyControls, exposureFixture } from "./exposure.fixture";
import { detailedCsv, detailedJson } from "../fixtures/ishares-details.mts";
import { exposureCompositions } from "../fixtures/exposure-data.mts";

test("detailed issuer data keeps small holdings visible with their dated provenance", async ({ page }) => {
  const { ETF_ESTIMATE_REFERENCES, ETF_SOURCES, parseIsharesComposition } = await import("@folioma/core");
  const { errors } = await exposureFixture(page);
  const composition = parseIsharesComposition(detailedCsv, ETF_SOURCES.find(source => source.isin === "IE00B4L5Y983")!, detailedJson);
  await page.route("**/api/etf-compositions", route => route.fulfill({ json: { compositions: [
    { ...composition, isin: "FR001400U5Q4", estimate: ETF_ESTIMATE_REFERENCES.FR001400U5Q4 }, exposureCompositions[1],
  ] } }));
  await page.goto("/dashboard");
  await navigateDashboard(page, "Répartition");
  await page.getByRole("button", { name: "Entreprises", exact: true }).click();
  await page.getByLabel("Rechercher une entreprise").fill("nissan");
  const company = page.locator(".ce-company");
  await expect(company).toHaveCount(1);
  await expect(company.locator("summary")).toContainText("< 0,01 %");
  await expect(company.locator("summary")).toContainText("0,05");
  await company.locator("summary").click();
  await expect(company.getByRole("link", { name: "ISIN et pondérations détaillées" })).toHaveAttribute("href", /asOfDate=20261126$/);
  await expect(company).not.toContainText("Rapprochement non vérifié");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.locator(".ce-view").evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test("company exposure supports search, overlaps, contributions, currency, portfolio and asset scope", async ({ page }) => {
  const { state, errors } = await exposureFixture(page);
  await page.goto("/dashboard");
  await navigateDashboard(page, "Répartition");
  await checkCompanyControls(page);
  await page.screenshot({ path: ".context/company-exposure-web.png", fullPage: true });
  await page.locator("aside select").nth(1).selectOption("USD");
  await expect(page.locator(".ce-company summary").first()).toContainText("380,00");
  await expect(page.locator(".ce-company summary").first()).toContainText("11,88 %");
  await page.locator("aside select").first().selectOption("2");
  await expect(page.locator(".ce-company summary")).toHaveCount(1);
  await expect(page.locator(".ce-company summary")).toContainText("200,00");
  await expect(page.locator(".ce-company summary")).toContainText("100,00 %");
  await expect(page.locator(".ce-sources")).toHaveCount(0);
  await page.getByRole("button", { name: "Filtre : Tous", exact: true }).click();
  await page.getByRole("button", { name: "Filtre : Actions", exact: true }).click();
  await expect(page.locator(".ce-company")).toHaveCount(0);
  await expect(page.getByText("Aucune exposition à une entreprise ne peut être calculée pour les positions sélectionnées.")).toBeVisible();
  expect(state.requests).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test("free accounts open the company paywall by keyboard and return without requesting an analysis", async ({ page }) => {
  const { state, errors } = await exposureFixture(page, { paid: false });
  await page.goto("/dashboard");
  await navigateDashboard(page, "Répartition");
  const button = page.getByRole("button", { name: "Entreprises", exact: true });
  await expect(button).toBeEnabled();
  await button.focus();
  await button.press("Enter");
  const wall = page.getByRole("region", { name: "Entreprises — accès Premium" });
  await expect(wall.getByRole("heading", { name: "Voyez ce qui se cache derrière vos ETF." })).toBeFocused();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".ce-view")).toHaveCount(0);
  await expect(wall.getByText("Réservé à Premium", { exact: true })).toBeVisible();
  expect(state.requests).toBe(0);
  await page.keyboard.press("Escape");
  await expect(wall).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Vue d’ensemble", exact: true })).toBeFocused();
  expect(errors).toEqual([]);
});

test("company analysis retries API errors and ignores an old response after changing portfolios", async ({ page }) => {
  const { state, errors } = await exposureFixture(page);
  state.failure = true;
  await page.goto("/dashboard");
  await navigateDashboard(page, "Répartition");
  await page.getByRole("button", { name: "Entreprises", exact: true }).click();
  await expect(page.locator(".ce-view [role=alert]")).toContainText("Analyse indisponible");
  state.failure = false;
  await page.getByRole("button", { name: "Réessayer", exact: true }).click();
  await expect(page.locator(".ce-company")).toHaveCount(2);
  let release!: () => void;
  state.pending = new Promise(resolve => { release = resolve; });
  await page.locator(".ce-view").getByRole("button", { name: "Actualiser", exact: true }).click();
  await expect(page.locator(".ce-view [role=status]")).toBeVisible();
  await page.locator("aside select").first().selectOption("2");
  await expect(page.locator(".ce-company summary")).toHaveCount(1);
  release();
  await expect(page.locator(".ce-company summary")).toContainText("100,00 %");
  await expect(page.locator(".ce-sources")).toHaveCount(0);
  expect(errors).toEqual([]);
});

for (const width of [1440, 390]) {
  test(`estimated exposure explains coverage and contributions at ${width}px`, async ({ page }) => {
    const { checkEstimatedCompanyControls } = await import("./exposure.fixture");
    const { state, errors } = await exposureFixture(page, { estimates: true });
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/dashboard");
    await navigateDashboard(page, "Répartition");
    await checkEstimatedCompanyControls(page);
    expect(state.requestedEstimates).toBe(true);
    await page.locator(".ce-view").evaluate(element => { element.scrollTop = 0; });
    await page.screenshot({ path: `.context/company-estimates-${width}.png`, fullPage: true });
    expect(errors).toEqual([]);
  });
}
