import { test, expect, type Page } from "@playwright/test";
import * as data from "../fixtures/premium-analysis.mts";
import { navigateDashboard } from "./navigation";
import { exposureFixture } from "./exposure.fixture";

async function fixture(page: Page, paid = true) {
  const base = await exposureFixture(page, { paid });
  const state = { context: structuredClone(data.analysisContext), fees: structuredClone(data.analysisFees), denied: false, calls: 0, writes: 0, compositionsDelay: null as Promise<void> | null, compositions: structuredClone(data.analysisCompositions) };
  await page.route("**/api/premium-analysis**", async route => {
    state.calls++;
    if (state.denied) return route.fulfill({ status: 403, json: { error: "Premium requis." } });
    if (route.request().url().endsWith("/fees")) return route.fulfill({ json: { fees: state.fees } });
    if (route.request().method() !== "GET") state.writes++;
    return route.fulfill({ json: state.context });
  });
  await page.route("**/api/etf-compositions", async route => {
    const body = route.request().postDataJSON() as { isins: string[]; includeEstimates?: boolean };
    const compositions = structuredClone(state.compositions.filter(item => body.isins.includes(item.isin)));
    const delay = state.compositionsDelay; await delay;
    if (state.denied) return route.fulfill({ status: 403, json: { error: "Premium requis." } });
    return route.fulfill({ json: { compositions } });
  });
  return { ...base, analysis: state };
}
async function openScope(page: Page) {
  if (await page.locator(".pa-scope").getAttribute("open") === null) await page.locator(".pa-scope > summary").click();
}
const open = async (page: Page) => { await page.goto("/dashboard?view=etf"); await expect(page.getByRole("heading", { name: "Frais des ETF", exact: true })).toBeVisible(); };

test("ETF fees, comparison, portfolio selection and refresh preserve a read-only scope", async ({ page }, info) => {
  const { analysis, errors } = await fixture(page); await open(page);
  await expect(page.locator(".pa-fee-hero")).toContainText("2,75");
  await expect(page.locator(".pa-fee-row")).toHaveCount(2);
  await expect(page.locator(".pa-comparisons article")).toHaveCount(5);
  await page.getByText("Comparer les frais sur un même indice", { exact: true }).click();
  await page.getByLabel("Indice", { exact: true }).selectOption("S&P 500");
  await expect(page.locator(".pa-comparisons article")).toHaveCount(2);
  await openScope(page); await page.getByLabel("Compte-titres", { exact: true }).check();
  await expect(page.locator(".pa-fee-hero")).toContainText("2,75");
  await page.getByLabel("Mon PEA", { exact: true }).uncheck();
  await expect(page.getByText("Aucun ETF identifié dans cette sélection.")).toBeVisible();
  await page.getByLabel("Mon PEA", { exact: true }).check();
  analysis.fees = analysis.fees.filter(row => row.isin !== "FR0011871128");
  await page.locator(".pa-view").getByRole("button", { name: "Actualiser", exact: true }).click();
  await expect(page.locator(".pa-fee-hero")).toContainText("66,67 %");
  await expect(page.getByText("Le total de vos frais n’est pas encore connu.")).toBeVisible();
  if (await page.locator(".pa-scope").getAttribute("open") !== null) await page.locator(".pa-scope > summary").click();
  await page.locator(".dashboard-main, .pa-view").evaluateAll(elements => elements.forEach(element => element.scrollTo(0, 0)));
  if (info.project.name === "chromium") await page.screenshot({ path: ".context/premium-etf-desktop.png", fullPage: true });
  expect(analysis.writes).toBe(0); expect(errors).toEqual([]);
});

test("simulate a new ETF and consolidate underlying exposures on a phone", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { errors } = await fixture(page); await open(page);
  await page.getByRole("button", { name: "Tester un ETF", exact: false }).click();
  await page.getByLabel("ETF à tester", { exact: true }).selectOption("IE00B4L5Y983");
  await expect(page.locator(".pa-metrics")).toContainText("500,00");
  await expect(page.getByText("Absente des données connues", { exact: true })).toBeVisible();
  await page.getByLabel("Montant hypothétique (€)").fill("0");
  await expect(page.getByText(/Saisissez un montant positif/)).toBeVisible();
  await page.getByLabel("Montant hypothétique (€)").fill("1000,25");
  await expect(page.locator(".pa-metrics")).toContainText("500,13");
  await page.getByRole("button", { name: "Vue consolidée", exact: false }).click();
  await openScope(page); await page.getByLabel("Compte-titres", { exact: true }).check();
  await expect(page.locator(".pa-metrics")).toContainText("1 700,00");
  await expect(page.locator(".pa-breakdowns")).toContainText("Non documenté");
  await expect(page.locator(".pa-breakdowns")).toContainText("États-Unis");
  await page.getByLabel("Rechercher une entreprise consolidée").fill("Apple");
  await expect(page.locator(".pa-company")).toHaveCount(1);
  await expect(page.locator(".pa-company")).toContainText("290,00");
  expect(await page.locator(".pa-view").evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (await page.locator(".pa-scope").getAttribute("open") !== null) await page.locator(".pa-scope > summary").click();
  await page.locator(".dashboard-main, .pa-view").evaluateAll(elements => elements.forEach(element => element.scrollTo(0, 0)));
  if (info.project.name === "chromium") await page.screenshot({ path: ".context/premium-etf-mobile.png", fullPage: true });
  expect(errors).toEqual([]);
});

test("rapid portfolio changes ignore obsolete compositions and denied refresh clears private data", async ({ page }) => {
  const { analysis } = await fixture(page); await open(page);
  await page.getByRole("button", { name: "Vue consolidée", exact: false }).click();
  await expect(page.locator(".pa-company")).toHaveCount(2);
  let release!: () => void;
  analysis.compositionsDelay = new Promise(resolve => { release = resolve; });
  await openScope(page); await page.getByLabel("Compte-titres", { exact: true }).check();
  analysis.compositionsDelay = null;
  await page.getByLabel("Mon PEA", { exact: true }).uncheck();
  await expect(page.locator(".pa-company")).toHaveCount(1);
  release(); await expect(page.locator(".pa-company")).toContainText("100,00");
  analysis.denied = true;
  await page.locator(".pa-view").getByRole("button", { name: "Actualiser", exact: true }).click();
  await expect(page.getByText(/Votre accès Premium a expiré/)).toBeVisible();
  await expect(page.locator(".pa-scope")).toHaveCount(0);
  await expect(page.locator(".pa-company")).toHaveCount(0);
});

test("free discovery from pricing opens the ETF paywall without private analysis requests", async ({ page }) => {
  const { analysis, errors } = await fixture(page, false);
  await page.goto("/pricing"); await page.getByRole("link", { name: "Découvrir les outils ETF" }).click();
  await expect(page.getByRole("heading", { name: "Allez au-delà du nom de vos ETF." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Débloquer avec Premium" })).toBeVisible();
  await expect(page.getByText("Exemple illustratif · à encours constant")).toHaveCount(0);
  expect(analysis.calls).toBe(0);
  await page.getByRole("button", { name: "Revenir à la vue d’ensemble" }).click();
  await expect(page.getByRole("heading", { name: "Répartition du portefeuille" })).toBeVisible();
  expect(errors).toEqual([]);
});

test.describe("contextual paywalls on touch screens", () => {
  test.use({ hasTouch: true });
  test("each free tab opens its own paywall without mounting an analysis", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { analysis, state, errors } = await fixture(page, false);
    await page.goto("/dashboard"); await navigateDashboard(page, "Répartition");
    const nav = page.getByRole("navigation", { name: "Affichage de la répartition" });
    for (const label of ["Entreprises", "Prochain versement", "Outils ETF"]) {
      const button = nav.getByRole("button", { name: label, exact: true });
      await expect(button).toBeEnabled();
      await button.tap();
      await expect(page.getByRole("region", { name: `${label} — accès Premium` })).toBeVisible();
      await expect(button).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByRole("button", { name: "Débloquer avec Premium" })).toBeInViewport();
      await expect(page.locator(".cp-view, .pa-view, .ce-view")).toHaveCount(0);
    }
    expect(analysis.calls).toBe(0); expect(state.requests).toBe(0); expect(errors).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole("button", { name: "Revenir à la vue d’ensemble" }).click();
    await expect(page.getByRole("heading", { name: "Répartition du portefeuille" })).toBeVisible();
  });
});

test("partial analysis gives a readable answer and keeps all reported ETF identities visible on a narrow phone", async ({ page }, info) => {
  const { analysis, errors } = await fixture(page);
  await page.setViewportSize({ width: 320, height: 900 });
  const names = [
    ["IE00BFY0GT14", "State Street SPDR MSCI World"],
    ["FR0011869312", "Amundi PEA Asie Pacifique hors Japon"],
    ["FR0014003N93", "Amundi MSCI World Swap II couvert EUR"],
    ["FR0014010HV4", "Amundi MSCI World ×2"],
  ];
  const template = analysis.context.portfolios[0];
  const quote = structuredClone(template.quotes[0]!);
  template.holdings = names.map(([isin], index) => ({ id: `reported-${index}`, code: isin, shares: 10, costBasis: 80, assetType: "stock" }));
  template.quotes = names.map(([isin, name]) => ({ ...quote, name, today: { ...quote.today, current: 100 }, info: { ...quote.info, isin, sector: "ETF" } }));
  analysis.fees = [{ ...analysis.fees[0], isin: names[0][0], rate: .0012 }];
  await open(page);
  await expect(page.locator(".pa-fee-hero")).toContainText("Estimation partielle · 1 ligne ETF sur 4");
  await expect(page.locator(".pa-fee-hero")).toContainText("sur la partie connue");
  await expect(page.locator(".pa-fee-hero")).toContainText("25,00 %");
  await expect(page.locator(".pa-fee-row")).toHaveCount(4);
  for (const [,name] of names) await expect(page.locator(".pa-fee-row").filter({ hasText: name })).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator(".dashboard-main").evaluate(element => element.scrollTo(0, 0));
  if (info.project.name === "chromium") await page.screenshot({ path: ".context/analysis-fees-mobile.png", fullPage: true });
  await page.getByRole("button", { name: "Tester un ETF", exact: true }).click();
  await expect(page.getByLabel("ETF à tester", { exact: true }).locator('option[value="FR0014010HV4"]')).toHaveCount(0);
  await page.getByRole("button", { name: "Vue consolidée", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Un seul portefeuille sélectionné" })).toBeVisible();
  await expect(page.locator(".pa-metrics")).toContainText("4 000,00");
  expect(errors).toEqual([]);
});
