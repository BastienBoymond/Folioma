import { test, expect, type Locator, type Page } from "@playwright/test";
import { dividendsFixture } from "./dividends.fixture";
import { portfolioFixture } from "./portfolio.fixture";
import { navigateDashboard } from "./navigation";
import { exposureFixture, checkCompanyControls } from "./exposure.fixture";

test.use({ hasTouch: true });

async function mobileFixture(page: Page, empty = false) {
  const fixture = await dividendsFixture(page);
  fixture.state.portfolioName = "Portefeuille familial pour les investissements à long terme";
  fixture.state.nameSuffix = " — Investissement international à long terme";
  fixture.state.multiplier = 100000;
  if (empty) {
    fixture.state.holdings = [];
    fixture.data.entries = [];
    fixture.data.shareDistributions = [];
  }
  await page.route("https://accounts.google.com/**", route => route.abort());
  await page.route("**/api/portfolios/*/shares", route => route.fulfill({ json: [] }));
  await page.route("**/api/goals/*", route => route.fulfill({ json: null }));
  await page.route("**/api/contributions/*", route => route.fulfill({ json: [] }));
  await page.route("**/api/history/*", route => route.fulfill({ json: empty ? { dates: [], stocks: {}, names: {}, portfolio: [] } : {
    dates: ["2026-10-22", "2026-10-23"], stocks: {}, names: {},
    portfolio: [{ totalValue: 10000000, totalCost: 9000000, gainLossPercent: 10 }, { totalValue: 11000000, totalCost: 9000000, gainLossPercent: 20 }],
  } }));
  await page.route("**/api/earn/rates*", route => route.fulfill({ json: { rates: { BTC: { flexible: 0.02, staking: [{ duration: 30, apy: 0.04, soldOut: false }] } } } }));
  return fixture;
}

async function fitsHorizontally(locator: Locator) {
  await expect(locator).toBeVisible();
  expect(await locator.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
}

async function fitsViewport(locator: Locator) {
  await locator.scrollIntoViewIfNeeded();
  await expect(locator).toBeInViewport();
  expect(await locator.evaluate(element => {
    const rect = element.getBoundingClientRect();
    return rect.left >= -1 && rect.right <= innerWidth + 1 && rect.top >= -1 && rect.bottom <= innerHeight + 1;
  })).toBe(true);
}

const screens = [
  { width: 320, height: 640 }, { width: 390, height: 844 }, { width: 430, height: 932 },
  { width: 768, height: 1024 }, { width: 1024, height: 768 }, { width: 1440, height: 1000 },
  { width: 844, height: 390 },
];

for (const screen of screens) for (const empty of [false, true]) {
  test(`all dashboard views at ${screen.width}x${screen.height}, ${empty ? "empty" : "populated"}`, async ({ page, browserName }) => {
    test.setTimeout(60000);
    const { errors } = await mobileFixture(page, empty);
    await page.setViewportSize(screen);
    await page.goto("/dashboard");
    await expect(page.locator(".dashboard-main")).toBeVisible();
    if (!empty) {
      await expect(page.locator(".treemap-cell").first()).toBeVisible();
      const canvas = page.locator(".treemap-canvas");
      await fitsHorizontally(canvas);
      expect((await canvas.boundingBox())!.width).toBeGreaterThan(250);
      if (screen.width < 1280) expect((await canvas.boundingBox())!.height).toBeGreaterThanOrEqual(320);
      await expect(page.locator(".history-chart canvas")).toBeVisible();
      if (screen.width < 1280) expect((await page.locator(".history-chart").boundingBox())!.height).toBeGreaterThanOrEqual(320);
      if (screen.width === 390 || screen.width === 1440) {
        await page.mouse.move(0, 0);
        await page.screenshot({ path: `.context/mobile-${browserName}-${screen.width}-overview.png`, animations: "disabled" });
      }
    }
    for (const view of ["Treemap", "Portefeuille", "Patrimoine", "Historique", "Rendement Crypto", "Répartition", "Dividendes", "Simulation"]) {
      await navigateDashboard(page, view);
      await fitsHorizontally(page.locator(".dashboard-main"));
      if (view === "Historique" && !empty) {
        await fitsHorizontally(page.locator(".history-controls"));
        await fitsViewport(page.getByRole("combobox", { name: "Indice de comparaison" }));
        await page.getByRole("button", { name: "1M", exact: true }).click();
      }
      if (view === "Rendement Crypto" && !empty) {
        await expect(page.locator(".earn-strategy")).toHaveCount(2);
        for (const row of await page.locator(".earn-strategy").all()) {
          await fitsHorizontally(row);
          await fitsViewport(row.locator(".earn-apy"));
          await fitsViewport(row.locator(".earn-gain"));
        }
        await page.locator(".earn-strategy").first().tap();
        await expect(page.locator(".earn-strategy").first()).toHaveAttribute("aria-pressed", "true");
        if (screen.width === 390) await page.screenshot({ path: `.context/mobile-${browserName}-crypto.png`, animations: "disabled" });
      }
      if (view === "Dividendes") {
        await expect(page.getByRole("heading", { name: "Dividendes et actions gratuites", exact: true })).toBeVisible();
        await page.getByRole("button", { name: /Décembre 2026/ }).scrollIntoViewIfNeeded();
        await fitsViewport(page.getByRole("button", { name: /Décembre 2026/ }));
        await page.getByRole("button", { name: /Décembre 2026/ }).click();
      }
      if (view === "Simulation") {
        await fitsViewport(page.getByRole("button", { name: "Enregistrer la simulation", exact: true }));
        await expect(page.getByRole("heading", { name: "Simulation de capital" })).toBeVisible();
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    expect(errors).toEqual([]);
  });
}

test("drawer traps and restores focus, scrolls on short screens, and closes on actions and resizing", async ({ page }) => {
  const { errors } = await mobileFixture(page);
  await page.setViewportSize({ width: 390, height: 500 });
  await page.goto("/dashboard");
  const menu = page.getByRole("button", { name: "Ouvrir le menu" });
  await menu.tap();
  const drawer = page.getByRole("dialog", { name: "Navigation", exact: true });
  await expect(drawer.getByRole("button", { name: "Fermer le menu" })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(drawer.getByRole("button", { name: "Mon compte", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(drawer.getByRole("button", { name: "Fermer le menu" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await menu.tap();
  await drawer.getByLabel("Portefeuille actif").selectOption("2");
  await expect(page.locator(".dashboard-mobile-header")).toContainText("Crypto");
  await drawer.locator("summary").click();
  await drawer.getByLabel("Devise principale").selectOption("USD");
  await drawer.getByLabel("Devise secondaire").selectOption("GBP");
  await drawer.getByRole("button", { name: "Filtre : Tous", exact: true }).click();
  await expect(drawer.getByRole("button", { name: "Filtre : Actions", exact: true })).toBeVisible();
  await fitsViewport(drawer.getByRole("button", { name: "Mon compte", exact: true }));
  await page.mouse.click(380, 100);
  await expect(drawer).toHaveCount(0);
  await expect(menu).toBeFocused();
  await menu.tap();
  await drawer.getByRole("button", { name: "Partager", exact: true }).click();
  await expect(drawer).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await menu.tap();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await expect(drawer).toHaveCount(0);
  await expect(page.locator(".dashboard-desktop-navigation")).toBeVisible();
  await expect(page.locator("body")).not.toHaveCSS("overflow", "hidden");
  await page.setViewportSize({ width: 390, height: 844 });
  await navigateDashboard(page, "Portefeuille");
  await expect(page.locator(".dashboard-main")).toHaveJSProperty("scrollTop", 0);
  expect(errors).toEqual([]);
});

test("mobile portfolio forms preserve validation, failed saves, edits, removal and import", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 500 });
  const { state, errors } = await portfolioFixture(page);
  await page.getByRole("button", { name: "Modifier TOTALENERGIES" }).click();
  const dialog = page.getByRole("dialog");
  const save = dialog.getByRole("button", { name: "Enregistrer", exact: true });
  await page.getByLabel("Quantité", { exact: true }).fill("0");
  await save.click();
  await expect(page.getByLabel("Quantité", { exact: true })).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel("Quantité", { exact: true })).toBeFocused();
  expect(state.writes).toHaveLength(0);
  await page.getByLabel("Quantité", { exact: true }).fill("26");
  state.failWrite = true;
  await fitsViewport(save);
  await save.click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("alert")).toBeVisible();
  state.failWrite = false;
  await save.click();
  await expect(dialog).toHaveCount(0);
  expect(state.stocks["1"][0].shares).toBe(26);
  await page.getByRole("button", { name: "Ajouter un actif", exact: true }).click();
  await page.getByRole("button", { name: /Saisir.*code/i }).click();
  await page.getByLabel("ISIN ou symbole Boursorama", { exact: true }).fill("TEST");
  await page.getByLabel("Quantité", { exact: true }).fill("2");
  await page.getByLabel("Prix moyen d’achat par unité", { exact: true }).fill("10");
  await fitsViewport(dialog.getByRole("button", { name: "Ajouter l’actif", exact: true }));
  await dialog.getByRole("button", { name: "Ajouter l’actif", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "Retirer TEST", exact: true }).click();
  await fitsViewport(page.getByRole("alertdialog").getByRole("button", { name: "Retirer l’actif", exact: true }));
  await page.getByRole("alertdialog").getByRole("button", { name: "Retirer l’actif", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "Importer", exact: true }).click();
  await expect(page.getByText("Destination : Mon portefeuille")).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles({ name: "positions.csv", mimeType: "text/csv", buffer: Buffer.from("ISIN;Nom;Quantité;PRU;Devise\nFR0000120271;TotalEnergies;2;50;EUR\n") });
  await fitsHorizontally(page.locator(".dashboard-main"));
  await fitsViewport(page.getByRole("button", { name: "Importer 1 actif", exact: true }));
  await page.getByRole("button", { name: "Importer 1 actif", exact: true }).click();
  await expect(page.getByText("Import réussi !")).toBeVisible();
  await page.getByRole("button", { name: "Voir mon portefeuille" }).click();
  await page.getByRole("button", { name: "Importer", exact: true }).click();
  await fitsViewport(page.getByRole("button", { name: "← Retour au portefeuille" }));
  await page.getByRole("button", { name: "← Retour au portefeuille" }).click();
  await expect(page.getByRole("heading", { name: "Mon portefeuille", exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("mobile company details, stock dialogs and distribution retry remain reachable", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 500 });
  const exposure = await exposureFixture(page);
  await page.goto("/dashboard");
  await navigateDashboard(page, "Répartition");
  await checkCompanyControls(page);
  await fitsHorizontally(page.locator(".dashboard-main"));
  expect(exposure.errors).toEqual([]);

  const fixture = await mobileFixture(page);
  fixture.fail = true;
  await page.reload();
  await navigateDashboard(page, "Dividendes");
  await expect(page.locator(".dashboard-main").getByRole("alert")).toContainText("Impossible de charger les distributions.");
  await fitsViewport(page.getByRole("button", { name: "Réessayer", exact: true }));
  fixture.fail = false;
  await page.getByRole("button", { name: "Réessayer", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Dividendes et actions gratuites" })).toBeVisible();
  await navigateDashboard(page, "Treemap");
  await page.locator('.treemap-cell[role="button"]').first().tap();
  const dialog = page.getByRole("dialog");
  await fitsHorizontally(dialog);
  await fitsViewport(dialog.getByRole("button", { name: "Fermer", exact: true }));
  await dialog.getByRole("button", { name: "Fermer", exact: true }).tap();
  await expect(dialog).toHaveCount(0);
  expect(fixture.errors).toEqual([]);
});

test("standalone pages scroll on short screens and Google sign-in follows the available width", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 390 });
  await mobileFixture(page);
  await page.route("**/oauth/interaction/**", route => route.fulfill({ json: { clientName: "Assistant personnel pour mes investissements", writeRequested: true } }));
  await page.route("**/api/integrations", route => route.fulfill({ json: { premium: true, credentials: [], activity: [], mcpUrl: "https://api.example.test/mcp", apiUrl: "https://api.example.test/api/v1" } }));
  await page.addInitScript(() => {
    window.google = { accounts: { id: { initialize: () => {}, renderButton: (element, config) => {
      const button = document.createElement("button");
      button.textContent = "Continuer avec Google";
      button.style.width = `${config.width}px`;
      element.replaceChildren(button);
    } } } };
  });
  for (const route of ["login", "register", "pricing", "account", "connect"]) {
    await page.goto(`/${route}${route === "connect" ? "?request=mobile-fixture" : ""}`);
    await expect(page.locator(".standalone-page")).toBeVisible();
    await fitsHorizontally(page.locator(".standalone-page"));
    // An existing subscriber gets links but no button on /pricing.
    await fitsViewport(page.getByRole(route === "pricing" ? "link" : "button").last());
    if (route === "login" || route === "register") {
      await fitsViewport(page.getByRole("button", { name: "Continuer avec Google", exact: true }));
      await page.setViewportSize({ width: 430, height: 390 });
      await fitsHorizontally(page.locator(".standalone-page"));
      await page.setViewportSize({ width: 320, height: 390 });
    }
  }
});
