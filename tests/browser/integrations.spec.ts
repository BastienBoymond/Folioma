import { test, expect, type Page } from "@playwright/test";
import type { IntegrationSettings } from "@folioma/shared-types";
import { treemapAuth, treemapFixture } from "./treemap.fixture";

async function integrationFixture(page: Page) {
  const data: IntegrationSettings = {
    premium: true,
    mcpUrl: "https://api.folioma.test/mcp",
    apiUrl: "https://api.folioma.test/api/v1",
    credentials: [],
    activity: [],
  };
  const writes: unknown[] = [];
  await page.route("**/api/integrations**", async (route) => {
    const req = route.request();
    const send = (body: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(body),
      });
    if (req.method() === "POST") {
      const body = req.postDataJSON();
      writes.push(body);
      const credential = {
        id: String(data.credentials.length + 1),
        kind: "key" as const,
        name: body.name,
        permission: body.permission,
        prefix: "folioma_fixture",
        createdAt: new Date().toISOString(),
        expiresAt: new Date(
          Date.now() + body.expiresInDays * 86400000,
        ).toISOString(),
        lastUsedAt: null,
        revokedAt: null,
      };
      data.credentials.push(credential);
      return send({ credential, secret: "folioma_secret_displayed_once" }, 201);
    }
    if (req.method() === "DELETE") {
      const id = new URL(req.url()).pathname.split("/").pop();
      data.credentials = data.credentials.map((row) =>
        row.id === id ? { ...row, revokedAt: new Date().toISOString() } : row,
      );
      return send({ ok: true });
    }
    return send(data);
  });
  return { data, writes };
}
async function exerciseSettings(
  page: Page,
  state: Awaited<ReturnType<typeof integrationFixture>>,
) {
  await expect(
    page.getByRole("heading", { name: "API et assistants IA" }),
  ).toBeVisible();
  await expect(page.getByLabel("Permissions", { exact: true })).toHaveValue(
    "read",
  );
  await expect(page.getByLabel("Expiration", { exact: true })).toHaveValue(
    "90",
  );
  await page.getByLabel("Nom de la clé").fill("Mon analyse");
  await page
    .getByLabel("Permissions", { exact: true })
    .selectOption("read_write");
  await expect(
    page.getByText(/sans validation supplémentaire dans Folioma/),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Créer une clé", exact: true })
    .click();
  await expect(page.getByLabel("Nouvelle clé API")).toHaveValue(
    "folioma_secret_displayed_once",
  );
  expect(state.writes).toEqual([
    { name: "Mon analyse", permission: "read_write", expiresInDays: 90 },
  ]);
  await page.getByRole("button", { name: "J’ai conservé ma clé" }).click();
  await expect(page.getByLabel("Nouvelle clé API")).toHaveCount(0);
  state.data.premium = false;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByText(/Suspendu/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Créer une clé", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Révoquer Mon analyse" }).click();
  await expect(page.getByText(/Révoqué/)).toBeVisible();
  await page.getByText("Connecter un outil", { exact: true }).click();
  await expect(
    page.getByText("https://api.folioma.test/mcp", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Documentation de l’API" }),
  ).toHaveAttribute("href", "https://api.folioma.test/api/docs");
}
test("web account settings default to read-only, show the secret once and permit revocation after downgrade", async ({
  page,
}) => {
  const { errors } = await treemapFixture(page);
  const state = await integrationFixture(page);
  await page.goto("/account");
  await exerciseSettings(page, state);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.mouse.move(200, 650);
  await page.mouse.wheel(0, 2000);
  await expect(
    page.getByText("Activité récente", { exact: true }),
  ).toBeInViewport();
  await page.screenshot({
    path: ".context/integrations-web.png",
    fullPage: true,
  });
  expect(errors).toEqual([]);
});
test("consent keeps read-only selected and sends denied consent without authorizing", async ({
  page,
}) => {
  await treemapFixture(page);
  const decisions: unknown[] = [];
  await page.route("**/oauth/interaction/fixture", async (route) => {
    if (route.request().method() === "POST")
      decisions.push(route.request().postDataJSON());
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify(
        route.request().method() === "GET"
          ? { clientName: "Assistant de test", writeRequested: true }
          : { redirectTo: "http://127.0.0.1:3101/oauth/auth/finished" },
      ),
    });
  });
  await page.route("**/oauth/auth/finished", (route) =>
    route.fulfill({ body: "Connexion refusée." }),
  );
  await page.goto("/connect?request=fixture");
  await expect(
    page.getByRole("radio", { name: "Lecture seule", exact: true }),
  ).toBeChecked();
  await expect(
    page.getByRole("radio", { name: "Lecture et écriture", exact: true }),
  ).not.toBeChecked();
  await page.getByRole("button", { name: "Refuser", exact: true }).click();
  await expect(page).toHaveURL(/\/oauth\/auth\/finished$/);
  expect(decisions).toEqual([{ approved: false, permission: "read" }]);
});
test("consent sends a signed-out user to Folioma login with a local return path", async ({
  page,
}) => {
  await treemapFixture(page, false);
  await page.route("**/api/auth/login", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        ...treemapAuth.tokens,
        expiresIn: 3600,
        user: treemapAuth.user,
      }),
    }),
  );
  await page.route("**/oauth/interaction/fixture", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        clientName: "Assistant de test",
        writeRequested: false,
      }),
    }),
  );
  await page.goto("/connect?request=fixture");
  await expect(page).toHaveURL(/\/login\?redirect=/);
  expect(new URL(page.url()).searchParams.get("redirect")).toBe(
    "/connect?request=fixture",
  );
  await page.getByPlaceholder("vous@exemple.com").fill("fixture@example.test");
  await page.locator('input[type="password"]').fill("test-password");
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
  await expect(page).toHaveURL(/\/connect\?request=fixture$/);
  await expect(
    page.getByRole("radio", { name: "Lecture seule", exact: true }),
  ).toBeChecked();
  await expect(
    page.getByRole("radio", { name: "Lecture et écriture", exact: true }),
  ).toHaveCount(0);
});
test("login refuses an external return path disguised with a control character", async ({
  page,
}) => {
  await treemapFixture(page, false);
  await page.route("**/api/auth/login", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        ...treemapAuth.tokens,
        expiresIn: 3600,
        user: treemapAuth.user,
      }),
    }),
  );
  await page.goto(
    `/login?redirect=${encodeURIComponent("/\n/attacker.invalid")}`,
  );
  await page.getByPlaceholder("vous@exemple.com").fill("fixture@example.test");
  await page.locator('input[type="password"]').fill("test-password");
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});
test("web reloads external goal/holding changes while retaining an edited draft and recovering a deleted portfolio", async ({
  page,
}) => {
  const { state } = await treemapFixture(page);
  let monthly = 100;
  let deleted = false;
  await page.route("**/api/goals/*", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        monthlyContributionStocks: monthly,
        monthlyContributionCrypto: 0,
        annualRateOverrideStocks: 7,
        annualRateOverrideCrypto: 12,
        targetDate: "2030-01-01",
      }),
    }),
  );
  await page.route("**/api/contributions/*", (route) =>
    route.fulfill({ contentType: "application/json", body: "[]" }),
  );
  await page.route("**/api/portfolios/", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify(
        deleted
          ? [{ id: 2, name: "Remaining", isActive: true }]
          : [{ id: 1, name: "Mon portefeuille", isActive: true }],
      ),
    }),
  );
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Simulation", exact: true }).click();
  const field = page.locator("#sim-monthlyContributionStocks");
  await expect(field).toHaveValue("100");
  monthly = 200;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(field).toHaveValue("200");
  await field.fill("333");
  monthly = 400;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(field).toHaveValue("333");
  deleted = true;
  state.active = "2";
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(field).toHaveValue("400");
  await page.getByRole("button", { name: "Portefeuille", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Remaining", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".portfolio-name")).toHaveText(["BTC"]);
});
