import { test, expect, type Locator, type Page } from "@playwright/test";
import { portfolioFixture } from "./portfolio.fixture";
import { treemapFixture } from "./treemap.fixture";
import { navigateDashboard } from "./navigation";

test.use({ hasTouch: true });

async function fullyVisible(locator: Locator) {
  await expect(locator).toBeVisible();
  await expect.poll(() => locator.evaluate(element => {
    const rect = element.getBoundingClientRect();
    const viewport = window.visualViewport;
    const top = viewport?.offsetTop ?? 0;
    const bottom = top + (viewport?.height ?? innerHeight);
    return rect.width > 0 && rect.height > 0 && rect.left >= 0 && rect.right <= innerWidth + 1 && rect.top >= top - 1 && rect.bottom <= bottom + 1;
  })).toBe(true);
}

async function mockGoogle(page: Page) {
  await page.route("https://accounts.google.com/**", route => route.abort());
  await page.addInitScript(() => {
    window.google = { accounts: { id: { initialize: () => {}, renderButton: (element, config) => {
      const button = document.createElement("button");
      button.textContent = "Continuer avec Google";
      button.style.cssText = `width:${config.width}px;min-height:44px;background:white;color:#333;border-radius:4px;font-size:14px`;
      element.replaceChildren(button);
    } } } };
  });
}

test("a visitor can register after an error and add a first holding on a phone without Google", async ({ page, browserName }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { state, errors } = await portfolioFixture(page, [], { authenticate: false, navigate: false });
  await page.route("https://accounts.google.com/**", route => route.abort());
  let fail = true;
  const registrations: unknown[] = [];
  await page.route("**/api/auth/register", async route => {
    registrations.push(route.request().postDataJSON());
    await route.fulfill(fail ? { status: 409, json: { error: "Cette adresse email est déjà utilisée." } } : {
      json: { accessToken: "registered-fixture", refreshToken: "fixture", expiresIn: 3600, user: { id: 1, email: "new@example.test", tier: "free" } },
    });
  });
  await page.goto("/register");
  const email = page.getByLabel("Email", { exact: true });
  const password = page.getByLabel("Mot de passe", { exact: true });
  await expect(email).not.toBeFocused();
  await expect(email).toHaveAttribute("autocomplete", "email");
  await expect(password).toHaveAttribute("autocomplete", "new-password");
  await expect(page.getByRole("status")).toContainText("Continuez avec votre email");
  await email.fill("new@example.test");
  await password.fill("mobile-password");
  await page.getByRole("button", { name: "Afficher le mot de passe", exact: true }).tap();
  await expect(password).toHaveAttribute("type", "text");
  await expect(password).toHaveValue("mobile-password");
  await page.getByRole("button", { name: "Masquer le mot de passe", exact: true }).tap();
  await page.getByRole("button", { name: "S'inscrire", exact: true }).tap();
  await expect(page.getByRole("alert").filter({ hasText: "Cette adresse" })).toBeVisible();
  await expect(email).toHaveValue("new@example.test");
  await expect(password).toHaveValue("mobile-password");
  fail = false;
  await page.getByRole("button", { name: "S'inscrire", exact: true }).tap();
  await expect(page).toHaveURL(/dashboard/);
  await expect(page.getByRole("heading", { name: "Donnez vie à votre portefeuille." })).toBeVisible();
  const add = page.getByRole("button", { name: "Ajouter mon premier actif", exact: true });
  const importButton = page.getByRole("button", { name: "Importer un portefeuille", exact: true });
  await fullyVisible(add);
  await fullyVisible(importButton);
  await page.screenshot({ path: `.context/polish-${browserName}-welcome.png`, animations: "disabled" });
  await add.tap();
  await page.getByLabel("Rechercher un actif").fill("total");
  await page.getByRole("button", { name: /TOTALENERGIES.*Euronext Paris/ }).tap();
  await expect(page.getByLabel("Quantité", { exact: true })).toBeFocused();
  await page.getByLabel("Quantité", { exact: true }).fill("2,5");
  await page.getByLabel("Prix moyen d’achat par unité", { exact: true }).fill("50,25");
  await page.getByRole("button", { name: "Ajouter l’actif", exact: true }).tap();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".portfolio-name")).toHaveText(["TOTALENERGIES"]);
  expect(state.stocks["1"][0]).toMatchObject({ code: "1rPTTE", shares: 2.5, costBasis: 50.25 });
  expect(registrations).toHaveLength(2);
  await navigateDashboard(page, "Aperçu");
  await expect(page.locator(".dashboard-welcome")).toHaveCount(0);
  await expect(page.locator(".treemap-cell")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("the empty overview offers an import and empty treemaps keep their own space", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const { errors } = await portfolioFixture(page, [], { navigate: false });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Importer un portefeuille", exact: true }).tap();
  await expect(page.getByText("Destination : Mon portefeuille")).toBeVisible();
  await page.getByRole("button", { name: "← Retour au portefeuille" }).tap();
  await expect(page.getByRole("textbox", { name: "Rechercher dans mes actifs" })).toHaveCount(0);
  await navigateDashboard(page, "Treemap");
  const empty = page.locator(".treemap-empty");
  await expect(empty).toContainText("Aucun actif dans le portefeuille");
  expect((await empty.boundingBox())!.height).toBeGreaterThanOrEqual(320);
  const wealthBottom = await page.locator(".wealth-card").evaluate(el => el.getBoundingClientRect().bottom);
  expect((await empty.boundingBox())!.y).toBeGreaterThanOrEqual(wealthBottom - 1);
  await page.getByRole("button", { name: "Ajouter un actif", exact: true }).tap();
  await expect(page.getByRole("dialog", { name: "Ajouter un actif", exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("the drawer keeps navigation compact and its close and account buttons visible while scrolling", async ({ page, browserName }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { errors } = await treemapFixture(page);
  await page.route("**/api/integrations", route => route.fulfill({ json: { premium: true, credentials: [], activity: [], mcpUrl: "https://api.example.test/mcp", apiUrl: "https://api.example.test/api/v1" } }));
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ouvrir le menu" }).tap();
  const drawer = page.getByRole("dialog", { name: "Navigation", exact: true });
  expect((await drawer.getByLabel("Portefeuille actif").boundingBox())!.height).toBeGreaterThanOrEqual(44);
  for (const name of ["Aperçu", "Portefeuille", "Patrimoine", "Treemap", "Répartition", "Rendement Crypto", "Historique", "Dividendes", "Simulation"]) {
    await fullyVisible(drawer.getByRole("button", { name, exact: true }));
  }
  await expect(drawer.getByLabel("Devise principale")).toBeHidden();
  await page.screenshot({ path: `.context/polish-${browserName}-drawer.png`, animations: "disabled" });
  await page.setViewportSize({ width: 320, height: 390 });
  await drawer.locator("summary").tap();
  await drawer.getByLabel("Devise principale").selectOption("USD");
  await drawer.getByLabel("Devise secondaire").selectOption("GBP");
  expect((await drawer.getByLabel("Devise principale").boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await drawer.locator(".drawer-scroll").evaluate(el => { el.scrollTop = el.scrollHeight; });
  await fullyVisible(drawer.getByRole("button", { name: "Fermer le menu", exact: true }));
  await fullyVisible(drawer.getByRole("button", { name: "Mon compte", exact: true }));
  await drawer.getByRole("button", { name: "Mon compte", exact: true }).tap();
  await expect(page).toHaveURL(/account/);
  await expect(page.getByRole("dialog", { name: "Navigation", exact: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("holding dialogs keep cancel, save and close visible when the available viewport shrinks", async ({ page, browserName }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { errors } = await portfolioFixture(page);
  await page.getByRole("button", { name: "Modifier TOTALENERGIES" }).tap();
  const dialog = page.getByRole("dialog");
  for (const size of [{ width: 320, height: 390 }, { width: 844, height: 320 }]) {
    await page.setViewportSize(size);
    await fullyVisible(dialog.getByRole("button", { name: "Fermer", exact: true }));
    await fullyVisible(dialog.getByRole("button", { name: "Annuler", exact: true }));
    await fullyVisible(dialog.getByRole("button", { name: "Enregistrer", exact: true }));
    await dialog.locator(".holding-form-body").evaluate(el => { el.scrollTop = el.scrollHeight; });
    await fullyVisible(dialog.getByRole("button", { name: "Fermer", exact: true }));
    await fullyVisible(dialog.getByRole("button", { name: "Enregistrer", exact: true }));
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => {
    const viewport = window.visualViewport!;
    Object.defineProperty(viewport, "height", { configurable: true, value: 360 });
    Object.defineProperty(viewport, "offsetTop", { configurable: true, value: 24 });
    viewport.dispatchEvent(new Event("resize"));
  });
  await fullyVisible(dialog.getByRole("button", { name: "Fermer", exact: true }));
  await fullyVisible(dialog.getByRole("button", { name: "Enregistrer", exact: true }));
  await page.evaluate(() => {
    Reflect.deleteProperty(window.visualViewport!, "height");
    Reflect.deleteProperty(window.visualViewport!, "offsetTop");
    window.visualViewport!.dispatchEvent(new Event("resize"));
  });
  await dialog.locator(".holding-form-body").evaluate(el => { el.scrollTop = 0; });
  await page.screenshot({ path: `.context/polish-${browserName}-edit.png`, animations: "disabled" });
  await page.getByLabel("Quantité", { exact: true }).fill("0");
  await dialog.getByRole("button", { name: "Enregistrer", exact: true }).tap();
  await expect(page.getByLabel("Quantité", { exact: true })).toBeFocused();
  await dialog.getByRole("button", { name: "Annuler", exact: true }).tap();
  await expect(page.getByRole("button", { name: "Modifier TOTALENERGIES" })).toBeFocused();
  expect(errors).toEqual([]);
});

test("Google sign-in can load after the form and still sign in after resizing", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const { errors } = await portfolioFixture(page, [], { authenticate: false, navigate: false });
  let release: () => void = () => {};
  const loading = new Promise<void>(resolve => { release = resolve; });
  await page.route("https://accounts.google.com/gsi/client", async route => {
    await loading;
    await route.fulfill({ contentType: "application/javascript", body: `
      let credentialCallback;
      window.google = { accounts: { id: {
        initialize: config => { credentialCallback = config.callback; },
        renderButton: (element, config) => {
          const button = document.createElement('button');
          button.textContent = 'Continuer avec Google';
          button.style.width = config.width + 'px';
          button.onclick = () => credentialCallback({ credential: 'google-fixture' });
          element.replaceChildren(button);
        }
      } } };
    ` });
  });
  let token = "";
  await page.route("**/api/auth/google", async route => {
    token = route.request().postDataJSON().idToken;
    await route.fulfill({ json: { accessToken: "google-fixture", refreshToken: "fixture", expiresIn: 3600, user: { id: 1, email: "google@example.test", tier: "free" } } });
  });
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await expect(page.getByLabel("Email", { exact: true })).toBeVisible();
  release();
  const google = page.getByRole("button", { name: "Continuer avec Google", exact: true });
  await expect(google).toBeVisible();
  await page.setViewportSize({ width: 430, height: 932 });
  await fullyVisible(google);
  await google.tap();
  await expect(page).toHaveURL(/dashboard/);
  expect(token).toBe("google-fixture");
  await expect(page.locator(".dashboard-welcome")).toBeVisible();
  expect(errors).toEqual([]);
});

test("auth pages remain readable and actionable across phone, tablet and desktop sizes", async ({ page, browserName }) => {
  await mockGoogle(page);
  for (const size of [
    { width: 320, height: 568 }, { width: 390, height: 844 }, { width: 430, height: 932 },
    { width: 768, height: 1024 }, { width: 1024, height: 768 }, { width: 1440, height: 1000 }, { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(size);
    for (const mode of ["register", "login"]) {
      await page.goto(`/${mode}`);
      await expect(page.getByRole("button", { name: "Continuer avec Google", exact: true })).toBeVisible();
      const submit = page.getByRole("button", { name: mode === "register" ? "S'inscrire" : "Se connecter", exact: true });
      await submit.scrollIntoViewIfNeeded();
      await fullyVisible(submit);
      expect(await page.locator(".auth-card").evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await expect(page.getByLabel("Email", { exact: true })).toHaveCSS("font-size", "16px");
      if (size.width === 390) {
        await page.evaluate(() => scrollTo(0, 0));
        await page.screenshot({ path: `.context/polish-${browserName}-${mode}.png`, animations: "disabled" });
      }
    }
  }
});
