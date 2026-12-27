import { test, expect, type Page } from "@playwright/test";
import { exposureFixture } from "./exposure.fixture";
import { navigateDashboard } from "./navigation";
import type { ContributionPlanContext, ContributionPlanSettings } from "@folioma/shared-types";

async function fixture(page: Page, paid = true) {
  const base = await exposureFixture(page, { paid });
  const { CONTRIBUTION_DEMO } = await import("@folioma/core");
  const state = { context: structuredClone(CONTRIBUTION_DEMO) as ContributionPlanContext, reads: 0, writes: 0, denied: false, failSave: false, delay: null as Promise<void> | null };
  await page.route("**/api/contribution-plans/*", async route => {
    if (state.denied) return route.fulfill({ status: 403, json: { error: "Premium requis." } });
    if (route.request().method() === "PUT") {
      state.writes++;
      if (state.failSave) return route.fulfill({ status: 503, json: { error: "Enregistrement indisponible." } });
      state.context.settings = route.request().postDataJSON() as ContributionPlanSettings;
      return route.fulfill({ json: state.context.settings });
    }
    state.reads++; const context = structuredClone(state.context); await state.delay;
    return route.fulfill({ json: context });
  });
  return { ...base, planner: state };
}
async function openPlanner(page: Page) {
  await page.goto("/dashboard"); await navigateDashboard(page, "Répartition");
  await page.getByRole("button", { name: "Prochain versement", exact: true }).click();
}

test("Premium planner computes before/after, keeps cash, validates targets and persists settings", async ({ page }) => {
  const { planner, errors } = await fixture(page);
  await openPlanner(page);
  await expect(page.locator(".cp-metrics")).toContainText("1 300,00");
  await expect(page.getByRole("article", { name: "Résultat pour Placement B" })).toContainText("15 parts");
  await page.screenshot({ path: ".context/contribution-desktop.png", fullPage: true });
  await page.getByLabel("Montant à investir (€)").fill("10");
  await expect(page.locator(".cp-metrics")).toContainText("10,00");
  await page.getByLabel("Autoriser les fractions d’actions et d’ETF").check();
  await expect(page.getByRole("article", { name: "Résultat pour Placement B" })).toContainText("0,5 parts");
  await page.getByRole("button", { name: "Définir mes pourcentages" }).click();
  await page.getByLabel("Objectif de Placement B (%)").fill("39");
  await expect(page.getByText("La somme des objectifs doit être égale à 100 %.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Enregistrer mon plan" })).toBeDisabled();
  await page.getByLabel("Objectif de Placement B (%)").fill("40");
  planner.failSave = true; await page.getByRole("button", { name: "Enregistrer mon plan" }).click();
  await expect(page.getByText("Enregistrement indisponible.")).toBeVisible();
  planner.failSave = false; await page.getByRole("button", { name: "Enregistrer mon plan" }).click();
  await expect(page.getByText("Plan enregistré pour vos prochains versements.")).toBeVisible();
  expect(planner.context.settings!.budget).toBe(10); expect(planner.writes).toBe(2);
  await page.reload(); await navigateDashboard(page, "Répartition"); await page.getByRole("button", { name: "Prochain versement", exact: true }).click();
  await expect(page.getByLabel("Montant à investir (€)")).toHaveValue("10");
  expect(errors).toEqual([]);
});

test("free discovery from pricing gates contributions without loading private positions", async ({ page }) => {
  const { planner, errors } = await fixture(page, false);
  await page.goto("/pricing");
  await page.getByRole("link", { name: "Découvrir le prochain versement" }).click();
  await expect(page.getByRole("heading", { name: "Préparez votre prochain investissement." })).toBeVisible();
  await expect(page.getByLabel("Montant à investir (€)")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Enregistrer mon plan" })).toHaveCount(0);
  expect(planner.reads).toBe(0); expect(planner.writes).toBe(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("button", { name: "Débloquer avec Premium" })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "Revenir à la vue d’ensemble" }).click();
  await expect(page.getByRole("heading", { name: "Répartition du portefeuille" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("missing prices suspend results and a denied refresh removes private data", async ({ page }) => {
  const { planner } = await fixture(page);
  planner.context.portfolioName = "Mon PEA privé";
  planner.context.positions[0].priceEur = null;
  await openPlanner(page);
  await expect(page.getByText(/Calcul indisponible : un cours/)).toBeVisible();
  await expect(page.locator(".cp-hero")).toHaveCount(0);
  planner.denied = true; await page.locator(".cp-view").getByRole("button", { name: "Actualiser", exact: true }).click();
  await expect(page.getByText("Premium requis.")).toBeVisible();
  await expect(page.getByText(/Mon PEA privé/)).toHaveCount(0);
  await expect(page.getByLabel("Montant à investir (€)")).toHaveCount(0);
});

test("late requests cannot restore a previous portfolio", async ({ page }) => {
  const { planner } = await fixture(page);
  let release!: () => void;
  planner.delay = new Promise<void>(resolve => { release = resolve; });
  await openPlanner(page);
  await expect.poll(() => planner.reads).toBe(1);
  planner.context.portfolioName = "Autre portefeuille"; planner.context.settings!.budget = 500; planner.delay = null;
  await page.locator("aside select").first().selectOption("2");
  await expect(page.getByLabel("Montant à investir (€)")).toHaveValue("500");
  release(); await expect(page.locator(".cp-scope")).toContainText("Autre portefeuille");
  await expect(page.getByLabel("Montant à investir (€)")).toHaveValue("500");
});

test("first contribution needs only a budget and an explicit choice of current proportions", async ({ page }, info) => {
  const { planner, errors } = await fixture(page);
  planner.context.settings = null;
  await page.setViewportSize({ width: 390, height: 900 });
  await openPlanner(page);
  await expect(page.getByText("Commencez par le montant de votre versement.")).toBeVisible();
  await expect(page.getByLabel("Objectif de Placement A (%)")).toHaveCount(0);
  await page.getByLabel("Montant à investir (€)").fill("300");
  await expect(page.getByText(/Choisissez « Reprendre la répartition actuelle »/)).toBeVisible();
  await page.getByRole("button", { name: "Reprendre la répartition actuelle", exact: true }).click();
  await expect(page.locator(".cp-metrics")).toContainText("1 300,00");
  await expect(page.getByRole("article", { name: "Résultat pour Placement A" })).toContainText("4 parts");
  await expect(page.getByRole("button", { name: "Enregistrer mon plan" })).toBeEnabled();
  expect(planner.writes).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator(".dashboard-main").evaluate(element => element.scrollTo(0, 0));
  if (info.project.name === "chromium") await page.screenshot({ path: ".context/analysis-planner-mobile.png", fullPage: true });
  expect(errors).toEqual([]);
});
