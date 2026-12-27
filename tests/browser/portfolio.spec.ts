import { test, expect } from "@playwright/test";
import { portfolioFixture as setup, original, result } from "./portfolio.fixture";
const tteName = "TOTALENERGIES", worldName = "Amundi MSCI World Swap UCITS ETF";
const initialNames = [tteName, "UNAVAILABLE", "BTC", worldName];

test("holding headers cycle through both directions and original order with keyboard access and no writes", async ({ page }) => {
  const { state, errors } = await setup(page);
  const rows = page.locator(".portfolio-name");
  await expect(rows).toHaveText(initialNames);
  await expect(page.locator("th[aria-sort]")).toHaveCount(0);
  const cases = [
    { label: "Actif", ascending: [worldName, "BTC", tteName, "UNAVAILABLE"], descending: ["UNAVAILABLE", tteName, "BTC", worldName] },
    { label: "Quantité", ascending: ["BTC", "UNAVAILABLE", tteName, worldName], descending: [worldName, tteName, "UNAVAILABLE", "BTC"] },
    { label: "Prix moyen d’achat", ascending: ["UNAVAILABLE", tteName, worldName, "BTC"], descending: ["BTC", worldName, tteName, "UNAVAILABLE"] },
    { label: "Valeur actuelle", ascending: ["BTC", tteName, worldName, "UNAVAILABLE"], descending: [worldName, tteName, "BTC", "UNAVAILABLE"] },
  ];
  for (const item of cases) {
    const header = page.getByRole("columnheader", { name: item.label, exact: true });
    const button = header.getByRole("button");
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(button).toBeFocused();
    await expect(header).toHaveAttribute("aria-sort", "ascending");
    await expect(button.locator(".lucide-arrow-up")).toBeVisible();
    await expect(rows).toHaveText(item.ascending);
    await page.keyboard.press("Space");
    await expect(header).toHaveAttribute("aria-sort", "descending");
    await expect(button.locator(".lucide-arrow-down")).toBeVisible();
    await expect(rows).toHaveText(item.descending);
    await button.click();
    await expect(page.locator("th[aria-sort]")).toHaveCount(0);
    await expect(rows).toHaveText(initialNames);
  }
  await page.getByRole("button", { name: "Valeur actuelle", exact: true }).click();
  await page.getByRole("button", { name: "Valeur actuelle", exact: true }).click();
  await page.getByRole("button", { name: "Actif", exact: true }).click();
  await expect(page.getByRole("columnheader", { name: "Actif", exact: true })).toHaveAttribute("aria-sort", "ascending");
  await expect(page.locator("th[aria-sort]")).toHaveCount(1);
  expect(state.writes).toEqual([]);
  expect(state.stocks["1"]).toEqual(original);
  expect(errors).toEqual([]);
});

test("holding sorting survives filters, empty results and an edited quantity", async ({ page }) => {
  const { state } = await setup(page);
  const rows = page.locator(".portfolio-name");
  await expect(rows).toHaveText(initialNames);
  await page.getByRole("button", { name: "Quantité", exact: true }).click();
  await page.getByRole("button", { name: "Quantité", exact: true }).click();
  const header = page.getByRole("columnheader", { name: "Quantité", exact: true });
  await page.getByRole("button", { name: "ETF", exact: true }).click();
  await expect(rows).toHaveText([worldName]);
  await expect(header).toHaveAttribute("aria-sort", "descending");
  await page.getByRole("button", { name: "Tous", exact: true }).click();
  const search = page.getByRole("textbox", { name: "Rechercher dans mes actifs" });
  await search.fill("total");
  await expect(rows).toHaveText([tteName]);
  await search.fill("absent");
  await expect(page.getByText("Aucun actif ne correspond")).toBeVisible();
  await page.getByRole("button", { name: "Effacer les filtres" }).click();
  await expect(rows).toHaveText([worldName, tteName, "UNAVAILABLE", "BTC"]);
  expect(state.writes).toEqual([]);
  await page.getByRole("button", { name: "Modifier TOTALENERGIES" }).click();
  await page.getByLabel("Quantité", { exact: true }).fill("1000");
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(rows).toHaveText([tteName, worldName, "UNAVAILABLE", "BTC"]);
  await expect(header).toHaveAttribute("aria-sort", "descending");
  expect(state.writes).toHaveLength(1);
  expect(state.writes[0].path).toBe("/portfolios/1/stocks/tte");
});

test("current-value sorting recomputes after quote refresh without resetting the selection", async ({ page }) => {
  const { state } = await setup(page);
  const rows = page.locator(".portfolio-name");
  await expect(rows).toHaveText(initialNames);
  await page.getByRole("button", { name: "Valeur actuelle", exact: true }).click();
  await expect(rows).toHaveText(["BTC", tteName, worldName, "UNAVAILABLE"]);
  state.prices.BTC = 1_000_000;
  await page.getByRole("button", { name: "Actualiser", exact: true }).click();
  await expect(rows).toHaveText([tteName, worldName, "BTC", "UNAVAILABLE"]);
  await expect(page.getByRole("columnheader", { name: "Valeur actuelle", exact: true })).toHaveAttribute("aria-sort", "ascending");
  expect(state.writes).toEqual([]);
});

test("purchase-price sorting follows refreshed exchange rates and keeps original purchase currencies visible", async ({ page }) => {
  await page.clock.install();
  const { state } = await setup(page);
  const rows = page.locator(".portfolio-name");
  await expect(rows).toHaveText(initialNames);
  await page.getByRole("button", { name: "Prix moyen d’achat", exact: true }).click();
  await expect(rows).toHaveText(["UNAVAILABLE", tteName, worldName, "BTC"]);
  await expect(page.locator(".portfolio-table-footer")).toContainText("Le tri compare leur équivalent en EUR.");
  state.rates.USD = 4;
  await page.clock.fastForward(60_001);
  await expect(rows).toHaveText([tteName, "UNAVAILABLE", worldName, "BTC"]);
  await expect(page.getByRole("columnheader", { name: "Prix moyen d’achat", exact: true })).toHaveAttribute("aria-sort", "ascending");
  const purchasePrice = page.locator(".portfolio-table tbody tr").filter({ hasText: tteName }).locator('[data-label="Prix moyen d’achat"]');
  await expect(purchasePrice).toHaveText("52,4312345 USD");
  await page.locator("aside select").nth(1).selectOption("USD");
  await expect(page.locator(".portfolio-table-footer")).toContainText("Le tri compare leur équivalent en USD.");
  await expect(rows).toHaveText([tteName, "UNAVAILABLE", worldName, "BTC"]);
  await expect(purchasePrice).toHaveText("52,4312345 USD");
  expect(state.writes).toEqual([]);
});

test("responsive sorting stays in sync with headers and resets when changing portfolios or reopening the page", async ({ page }) => {
  const { state, errors } = await setup(page);
  const rows = page.locator(".portfolio-name");
  await expect(rows).toHaveText(initialNames);
  await page.getByRole("button", { name: "Valeur actuelle", exact: true }).click();
  await page.getByRole("button", { name: "Valeur actuelle", exact: true }).click();
  await page.screenshot({ path: ".context/portfolio-sort-desktop.png", fullPage: true, animations: "disabled" });
  await page.setViewportSize({ width: 1050, height: 900 });
  const sortSelect = page.getByLabel("Trier par", { exact: true });
  await expect(sortSelect).toBeVisible();
  await expect(sortSelect).toHaveValue("totalValue");
  await expect(page.locator(".portfolio-table thead")).toBeHidden();
  await expect(page.getByRole("button", { name: "Trier par ordre croissant" })).toHaveText("Décroissant");
  await sortSelect.selectOption("costBasis");
  await expect(rows).toHaveText(["UNAVAILABLE", tteName, worldName, "BTC"]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Trier par ordre décroissant" }).click();
  await expect(rows).toHaveText(["BTC", worldName, tteName, "UNAVAILABLE"]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: ".context/portfolio-sort-mobile.png", fullPage: true, animations: "disabled" });
  await sortSelect.selectOption("");
  await expect(rows).toHaveText(initialNames);
  await sortSelect.selectOption("shares");
  await page.locator(".portfolio-mobile-selector select").selectOption("2");
  await expect(rows).toHaveText(["SOL"]);
  await expect(sortSelect).toHaveValue("");
  await page.locator(".portfolio-mobile-selector select").selectOption("1");
  await expect(rows).toHaveText(initialNames);
  await sortSelect.selectOption("name");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await expect(page.getByRole("columnheader", { name: "Actif", exact: true })).toHaveAttribute("aria-sort", "ascending");
  await expect(sortSelect).toBeHidden();
  await page.getByRole("button", { name: "Aperçu", exact: true }).click();
  await page.getByRole("button", { name: "Portefeuille", exact: true }).click();
  await expect(rows).toHaveText(initialNames);
  await expect(page.locator("th[aria-sort]")).toHaveCount(0);
  expect(state.writes).toEqual([]);
  expect(errors).toEqual([]);
});

test("holdings management shows missing prices, filters, import return and responsive cards", async ({ page }) => {
  const { errors } = await setup(page);
  await page.getByRole("button", { name: "Aperçu", exact: true }).click();
  await page.getByRole("button", { name: "Filtre : Tous", exact: true }).click();
  await page.getByRole("button", { name: "Filtre : Actions", exact: true }).click();
  await page.getByRole("button", { name: "Portefeuille", exact: true }).click();
  await expect(page.locator("aside").getByText(/11\s553,75\s€/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Modifier UNAVAILABLE" })).toBeVisible();
  await expect(page.getByText("Cours indisponible", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Positions", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Ajouter un placement" })).toHaveCount(0);
  await page.screenshot({ path: ".context/portfolio-desktop.png", fullPage: true, animations: "disabled" });
  await page.getByRole("button", { name: "ETF", exact: true }).click();
  await expect(page.getByRole("button", { name: /Modifier Amundi/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Modifier BTC" })).toHaveCount(0);
  await page.getByRole("button", { name: "Tous", exact: true }).click();
  await page.getByRole("textbox", { name: "Rechercher dans mes actifs" }).fill("UNAVAILABLE");
  await expect(page.getByRole("button", { name: "Modifier UNAVAILABLE" })).toBeVisible();
  await page.getByRole("textbox", { name: "Rechercher dans mes actifs" }).fill("");
  await page.getByRole("button", { name: "Importer", exact: true }).click();
  await expect(page.getByText("Destination : Mon portefeuille")).toBeVisible();
  await page.getByRole("button", { name: "← Retour au portefeuille" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("button", { name: "Modifier TOTALENERGIES" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: ".context/portfolio-mobile.png", fullPage: true, animations: "disabled" });
  await page.getByRole("button", { name: "Ajouter un actif", exact: true }).click();
  expect(await page.getByRole("dialog").evaluate(el => el.getBoundingClientRect().right <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: ".context/portfolio-add-mobile.png", fullPage: true, animations: "disabled" });
  expect(errors).toEqual([]);
});

test("selecting a listing preserves its provider code and requires explicit selection", async ({ page }) => {
  const { state } = await setup(page);
  await page.getByRole("button", { name: "Ajouter un actif", exact: true }).click();
  await page.getByLabel("Rechercher un actif", { exact: true }).fill("TotalEnergies");
  await expect(page.getByRole("button", { name: /TOTALENERGIES.*NYSE/ })).toBeVisible();
  await page.getByLabel("Quantité", { exact: true }).fill("0,25");
  await page.getByLabel("Prix moyen d’achat par unité").fill("23,41912345");
  await page.getByRole("button", { name: "Ajouter l’actif" }).click();
  await expect(page.getByText("Sélectionnez un actif ou saisissez son code.")).toBeVisible();
  expect(state.writes).toHaveLength(0);
  await page.getByRole("button", { name: /TOTALENERGIES.*NYSE/ }).click();
  await page.getByLabel("Devise", { exact: true }).selectOption("USD");
  await page.screenshot({ path: ".context/portfolio-add.png", fullPage: true, animations: "disabled" });
  await page.getByRole("button", { name: "Ajouter l’actif" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(state.writes[0]).toEqual({ path: "/portfolios/1/stocks", method: "POST", body: { code: "TTE", assetType: "stock", shares: 0.25, costBasis: 23.41912345, costBasisCurrency: "USD" } });
  await expect(page.getByRole("button", { name: "Ajouter un actif", exact: true })).toBeFocused();
});

test("manual entry remains available after lookup failure and validates fields", async ({ page }) => {
  const { state } = await setup(page);
  state.search = async () => { throw new Error("offline"); };
  await page.getByRole("button", { name: "Ajouter un actif", exact: true }).click();
  await page.getByLabel("Rechercher un actif", { exact: true }).fill("Total");
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("indisponible");
  await page.getByRole("button", { name: "Saisir un code manuellement" }).click();
  await page.getByLabel("ISIN ou symbole Boursorama").fill("FR0000120271");
  await page.getByLabel("Quantité", { exact: true }).fill("0");
  await page.getByLabel("Prix moyen d’achat par unité").fill("bad");
  await page.getByRole("button", { name: "Ajouter l’actif" }).click();
  await expect(page.getByText("Indiquez une quantité supérieure à zéro.")).toBeVisible();
  await page.getByLabel("Quantité", { exact: true }).fill("2,5");
  await page.getByLabel("Prix moyen d’achat par unité").fill("0");
  await page.getByRole("button", { name: "Ajouter l’actif" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(state.writes[0].body).toMatchObject({ code: "FR0000120271", shares: 2.5, costBasis: 0, costBasisCurrency: "EUR" });
});

test("edit survives refresh and failed save, keeps currency/precision and prevents duplicate writes", async ({ page }) => {
  const { state } = await setup(page);
  await page.getByRole("button", { name: "Modifier TOTALENERGIES" }).click();
  await expect(page.getByLabel("Prix moyen d’achat par unité")).toHaveValue("52.4312345");
  await expect(page.getByLabel("Devise", { exact: true })).toHaveValue("USD");
  await page.getByLabel("Quantité", { exact: true }).fill("26,125");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByLabel("Quantité", { exact: true })).toHaveValue("26,125");
  state.failWrite = true;
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toBeVisible();
  await expect(page.getByLabel("Quantité", { exact: true })).toHaveValue("26,125");
  state.failWrite = false;
  let release!: () => void;
  state.writeDelay = new Promise<void>(resolve => { release = resolve; });
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await page.getByRole("dialog").locator("form").evaluate(form => { form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
  await expect(page.getByRole("button", { name: "Enregistrement…" })).toBeDisabled();
  await page.keyboard.press("Escape"); await expect(page.getByRole("dialog")).toBeVisible();
  await expect.poll(() => state.writes.length).toBe(2);
  release();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(state.writes[1].body).toEqual({ shares: 26.125, costBasis: 52.4312345, costBasisCurrency: "USD" });
});

test("removal requires confirmation, can be cancelled and retains the holding on failure", async ({ page }) => {
  const { state } = await setup(page);
  await page.getByRole("button", { name: "Retirer UNAVAILABLE" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("UNAVAILABLE"); await expect(dialog).toContainText("Mon portefeuille");
  await dialog.getByRole("button", { name: "Annuler" }).click(); expect(state.writes).toHaveLength(0);
  await expect(page.getByRole("button", { name: "Retirer UNAVAILABLE" })).toBeFocused();
  await page.getByRole("button", { name: "Retirer UNAVAILABLE" }).click();
  state.failRemove = true;
  await dialog.getByRole("button", { name: "Retirer l’actif" }).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  expect(state.stocks["1"].some(s => s.id === "missing")).toBe(true);
  state.failRemove = false;
  await dialog.getByRole("button", { name: "Retirer l’actif" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Retirer UNAVAILABLE" })).toHaveCount(0);
  expect(state.writes.every(write => write.path === "/portfolios/1/stocks/missing")).toBe(true);
});

test("portfolio changes reset drafts and pending saves keep their original target", async ({ page }) => {
  const { state } = await setup(page);
  await page.getByRole("button", { name: "Modifier TOTALENERGIES" }).click();
  await page.getByLabel("Quantité", { exact: true }).fill("30");
  let release!: () => void;
  state.writeDelay = new Promise<void>(resolve => { release = resolve; });
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect.poll(() => state.writes.length).toBe(1);
  // Simulate an external selection while the overlay is saving.
  await page.locator("aside select").first().evaluate(select => { const element = select as HTMLSelectElement; element.value = "2"; element.dispatchEvent(new Event("change", { bubbles: true })); });
  await expect(page.getByRole("heading", { name: "Long terme", exact: true })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  release();
  await expect.poll(() => state.stocks["1"][0].shares).toBe(30);
  expect(state.writes[0].path).toBe("/portfolios/1/stocks/tte");
  await page.getByRole("button", { name: "Modifier SOL" }).click();
  await expect(page.getByLabel("Quantité", { exact: true })).toHaveValue("2");
});

test("obsolete search results are ignored and dialog traps keyboard focus", async ({ page }) => {
  const { state } = await setup(page);
  let release!: () => void;
  const delayed = new Promise<void>(resolve => { release = resolve; });
  state.search = async query => { if (query === "old") { await delayed; return [{ ...result, name: "Ancien résultat" }]; } return [{ ...result, name: "Nouveau résultat" }]; };
  await page.getByRole("button", { name: "Ajouter un actif", exact: true }).click();
  await page.getByLabel("Rechercher un actif", { exact: true }).fill("old");
  await page.waitForRequest(request => request.url().includes("query=old"));
  await page.getByLabel("Rechercher un actif", { exact: true }).fill("new");
  await expect(page.getByRole("button", { name: /Nouveau résultat/ })).toBeVisible();
  release();
  await expect(page.getByRole("button", { name: /Ancien résultat/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Ajouter l’actif" }).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("dialog").getByRole("button", { name: "Fermer" })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByRole("button", { name: "Ajouter l’actif" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Ajouter un actif", exact: true })).toBeFocused();
});

test("portfolio rename/delete remain separate and the last portfolio cannot be deleted", async ({ page }) => {
  await setup(page);
  await page.getByText("Gérer le portefeuille", { exact: true }).click();
  await page.getByRole("button", { name: "Renommer le portefeuille" }).click();
  await page.getByLabel("Nom du portefeuille", { exact: true }).fill("Investissements");
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Investissements" })).toBeVisible();
  await expect(page.getByText("Gérer le portefeuille", { exact: true })).toBeFocused();
  await page.getByText("Gérer le portefeuille", { exact: true }).click();
  await page.getByRole("button", { name: "Supprimer le portefeuille", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer le portefeuille" }).click();
  await expect(page.getByRole("heading", { name: "Long terme" })).toBeVisible();
  await page.getByText("Gérer le portefeuille", { exact: true }).click();
  await expect(page.getByRole("button", { name: "Supprimer le portefeuille", exact: true })).toBeDisabled();
});

test("empty portfolio supports crypto name search and editing very small quantities", async ({ page }) => {
  const { state } = await setup(page, []);
  await expect(page.getByRole("heading", { name: "Votre portefeuille commence ici" })).toBeVisible();
  state.search = async (_query, type) => { expect(type).toBe("crypto"); return [{ code: "BTC", name: "Bitcoin", symbol: "BTC", assetType: "crypto", exchange: "Binance" }]; };
  await page.getByRole("button", { name: "Ajouter mon premier actif" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Crypto", exact: true }).click();
  await page.getByLabel("Rechercher un actif", { exact: true }).fill("Bitcoin");
  await page.getByRole("button", { name: /Bitcoin.*Binance/ }).click();
  await expect(page.getByLabel("Prix moyen d’achat par unité")).toHaveValue("");
  await page.getByLabel("Quantité", { exact: true }).fill("0,00000001");
  await page.getByLabel("Prix moyen d’achat par unité").fill("61000");
  await page.getByRole("button", { name: "Ajouter l’actif" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Modifier BTC" }).click();
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(state.writes[1].body?.shares).toBe(1e-8);
});

test("CSV import keeps its selected destination and returns to the holdings list", async ({ page }) => {
  const { state } = await setup(page);
  await page.locator("aside select").first().selectOption("2");
  await expect(page.getByRole("heading", { name: "Long terme" })).toBeVisible();
  await page.getByRole("button", { name: "Importer", exact: true }).click();
  await page.locator('input[type="file"]').setInputFiles({ name: "positions.csv", mimeType: "text/csv", buffer: Buffer.from("ISIN;Nom;Quantité;PRU;Devise\nFR0000120271;TotalEnergies;2,5;52,431;EUR\n") });
  await page.getByRole("button", { name: "Importer 1 actif", exact: true }).click();
  await expect(page.getByText("Import réussi !")).toBeVisible();
  await page.getByRole("button", { name: "Voir mon portefeuille" }).click();
  await expect(page.getByRole("heading", { name: "Long terme" })).toBeVisible();
  expect(state.writes[0]).toMatchObject({ path: "/portfolios/2/stocks", body: { shares: 2.5, costBasis: 52.431, costBasisCurrency: "EUR", code: "FR0000120271" } });
});

test("refresh failure after a successful edit does not repeat the write or revert its quantity", async ({ page }) => {
  const { state } = await setup(page);
  await page.getByRole("button", { name: "Modifier TOTALENERGIES" }).click();
  await page.getByLabel("Quantité", { exact: true }).fill("30");
  state.failRead = true;
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText(/Actualisation impossible/)).toBeVisible();
  expect(state.writes).toHaveLength(1);
  const row = page.getByRole("row").filter({ has: page.getByRole("button", { name: "Modifier TOTALENERGIES" }) });
  await expect(row.locator('[data-label="Quantité"]')).toHaveText("30");
  await expect(row.locator('[data-label="Valeur actuelle"]')).toContainText("2 388,90");
  state.failRead = false;
  await page.getByRole("button", { name: "Actualiser", exact: true }).click();
  await expect(page.getByText(/Actualisation impossible/)).toHaveCount(0);
  expect(state.writes).toHaveLength(1);
});

test("holdings show the provider logo when one exists and fall back to initials otherwise", async ({ page }) => {
  const pixel = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");
  const known = ["/logos/isin/FR0000120271", "/logos/crypto/BTC"];
  await page.route("https://assets.parqet.com/**", route => {
    const path = new URL(route.request().url()).pathname;
    return known.includes(path) ? route.fulfill({ status: 200, contentType: "image/png", body: pixel }) : route.fulfill({ status: 404, body: "" });
  });
  const { errors } = await setup(page);
  const row = (text: string) => page.locator(".portfolio-table tbody tr", { hasText: text });
  await expect(row(tteName).locator("img.portfolio-logo")).toHaveAttribute("src", "https://assets.parqet.com/logos/isin/FR0000120271?format=png");
  await expect(row("BTC").locator("img.portfolio-logo")).toHaveAttribute("src", "https://assets.parqet.com/logos/crypto/BTC?format=png");
  await expect(row("UNAVAILABLE").locator(".portfolio-monogram")).toHaveText("UN");
  await expect(row(worldName).locator(".portfolio-monogram")).toHaveText("AM");
  await expect(page.locator("img.portfolio-logo")).toHaveCount(2);
  expect(errors).toEqual([]);
});
