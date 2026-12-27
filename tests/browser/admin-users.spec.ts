import { test, expect, type Page } from "@playwright/test";
import type {
  AdminUserDetail,
  AdminUserSummary,
  StockQuote,
} from "@folioma/shared-types";

const alice: AdminUserSummary = {
  id: 2,
  email: "alice@example.test",
  tier: "paid",
  createdAt: "2026-11-26T12:00:00Z",
  portfolioCount: 3,
  holdingCount: 4,
  manualAssetCount: 2,
};
const detail: AdminUserDetail = {
  user: alice,
  portfolios: [
    {
      id: "10",
      name: "PEA",
      isActive: true,
      stocks: [
        {
          id: "a",
          code: "SONY",
          shares: 2,
          costBasis: 23.419,
          costBasisCurrency: "USD",
          assetType: "stock",
        },
        {
          id: "b",
          code: "MISSING",
          shares: 3,
          costBasis: 12,
          costBasisCurrency: "EUR",
          assetType: "stock",
        },
      ],
    },
    {
      id: "11",
      name: "Long terme",
      isActive: false,
      stocks: [
        {
          id: "c",
          code: "WORLD",
          shares: 4,
          costBasis: 10,
          costBasisCurrency: "GBP",
          assetType: "stock",
        },
        {
          id: "d",
          code: "BTC",
          shares: 0.025,
          costBasis: 60000,
          costBasisCurrency: "EUR",
          assetType: "crypto",
        },
      ],
    },
    { id: "12", name: "Projet vide", isActive: false, stocks: [] },
  ],
  manualAssets: [
    {
      id: "savings",
      name: "Épargne de précaution",
      kind: "livret_a",
      value: 10000,
      currency: "EUR",
      updatedAt: "2026-11-20T12:00:00Z",
    },
    {
      id: "cash",
      name: "Compte USD",
      kind: "cash",
      value: 200,
      currency: "USD",
      updatedAt: "2026-11-21T12:00:00Z",
    },
  ],
};
const bob: AdminUserSummary = {
  id: 3,
  email: "bob@example.test",
  tier: "free",
  createdAt: "2026-11-25T12:00:00Z",
  portfolioCount: 0,
  holdingCount: 0,
  manualAssetCount: 0,
};

async function fixture(page: Page, authenticated = true) {
  if (authenticated)
    await page.addInitScript(() =>
      localStorage.setItem(
        "folioma_auth",
        JSON.stringify({
          tokens: {
            accessToken: "admin-fixture",
            refreshToken: "fixture",
            expiresAt: Date.now() + 3600000,
          },
          user: {
            id: 1,
            email: "owner@example.test",
            tier: "free",
            isAdmin: true,
          },
        }),
      ),
    );
  const state = {
    users: [
      alice,
      bob,
      ...Array.from({ length: 24 }, (_, i) => ({
        ...bob,
        id: i + 4,
        email: `user${i + 4}@example.test`,
      })),
    ],
    detail: structuredClone(detail),
    denied: false,
    notFound: false,
    unavailable: false,
    ratesUnavailable: false,
    quotesUnavailable: false,
    stale: false,
    detailDelay: null as Promise<void> | null,
    quoteDelay: null as Promise<void> | null,
    listRequests: 0,
    detailRequests: 0,
    quoteRequests: 0,
    writes: [] as string[],
    errors: [] as string[],
  };
  page.on("pageerror", (error) => state.errors.push(error.message));
  await page.route("**/api/**", async (route) => {
    const request = route.request(),
      url = new URL(request.url()),
      path = url.pathname.replace(/^\/api/, "");
    if (request.method() !== "GET" && path !== "/quotes/")
      state.writes.push(path);
    const send = (json: unknown, status = 200) =>
      route.fulfill({ status, json });
    if (path === "/auth/me")
      return send({
        id: 1,
        email: "owner@example.test",
        tier: "free",
        isAdmin: true,
      });
    if (path === "/stripe/subscription") return send({ tier: "free" });
    if (path.startsWith("/admin/")) {
      if (state.denied)
        return send({ error: "Accès réservé aux administrateurs." }, 403);
      if (state.unavailable)
        return send({ error: "Service indisponible. Réessayez." }, 503);
      if (path === "/admin/users") {
        state.listRequests++;
        const q = (url.searchParams.get("q") ?? "").toLowerCase();
        const users = state.users.filter(
          (user) =>
            (!q || user.email.includes(q) || String(user.id) === q) &&
            (!url.searchParams.get("tier") ||
              url.searchParams.get("tier") === "all" ||
              user.tier === url.searchParams.get("tier")) &&
            (!url.searchParams.get("assets") ||
              url.searchParams.get("assets") === "all" ||
              (url.searchParams.get("assets") === "with"
                ? user.holdingCount + user.manualAssetCount > 0
                : user.holdingCount + user.manualAssetCount === 0)),
        );
        const pageNumber = Number(url.searchParams.get("page") ?? 1);
        return send({
          items: users.slice((pageNumber - 1) * 25, pageNumber * 25),
          total: users.length,
          page: pageNumber,
          pageSize: 25,
        });
      }
      const match = path.match(/^\/admin\/users\/(\d+)$/);
      if (match) {
        state.detailRequests++;
        if (state.detailDelay && match[1] === "2") await state.detailDelay;
        if (state.notFound)
          return send({ error: "Utilisateur introuvable." }, 404);
        return send(
          match[1] === "2"
            ? state.detail
            : { user: bob, portfolios: [], manualAssets: [] },
        );
      }
    }
    if (path === "/exchange-rates")
      return state.ratesUnavailable
        ? send({ error: "Indisponible" }, 503)
        : send({
            base: "EUR",
            rates: { EUR: 1, USD: 2, GBP: 0.5 },
            status: "fresh",
            updatedAt: new Date().toISOString(),
            expiresAt: Date.now() + 3600000,
          });
    if (path === "/quotes/") {
      state.quoteRequests++;
      if (state.quoteDelay) await state.quoteDelay;
      if (state.quotesUnavailable)
        return send({ error: "Cours indisponibles" }, 503);
      const { stocks } = request.postDataJSON() as {
        stocks: { code: string }[];
      };
      return send({
        quotes: stocks.map(({ code }): StockQuote | null =>
          code === "MISSING"
            ? null
            : {
                symbol: code,
                name:
                  code === "WORLD"
                    ? "Fonds Monde ETF"
                    : code === "SONY"
                      ? "Sony Group"
                      : "Bitcoin",
                currency: code === "SONY" ? "USD" : "EUR",
                status: state.stale ? "stale" : "fresh",
                fetchedAt: new Date().toISOString(),
                today: {
                  current: code === "BTC" ? 60000 : code === "SONY" ? 100 : 50,
                  open: 1,
                  high: 1,
                  low: 1,
                  volume: 1,
                },
                previousClose: 1,
                change: { value: 0, percent: 0 },
                ticks: [],
                info: {
                  type: code === "WORLD" ? "ETF" : "stock",
                  symbol: code,
                  isin: "",
                  exchange: "",
                  eligibility: [],
                  provider: "",
                  issuer: "",
                  sector: "",
                  index: "",
                },
              },
        ),
      });
    }
    return send({ error: `Requête inattendue : ${path}` }, 404);
  });
  return state;
}

test.afterEach(async ({ page }) => {
  await page.goto("about:blank");
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test("list searches, filters, paginates and preserves its state when returning from a detail", async ({
  page,
}) => {
  const state = await fixture(page);
  await page.goto("/admin/users");
  await expect(
    page.getByText("26 utilisateurs", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Statistiques", exact: true }),
  ).toHaveAttribute("href", "/admin/analytics");
  expect(state.quoteRequests).toBe(0);
  await page.screenshot({
    path: ".context/admin-users-desktop.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Suivant", exact: true }).click();
  await expect(page.getByText("Page 2 sur 2")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Suivant", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Précédent", exact: true }).click();
  await expect(page.getByText("Page 1 sur 2")).toBeVisible();
  await page.getByRole("searchbox").fill("ALICE");
  await page.getByRole("button", { name: "Rechercher", exact: true }).click();
  await expect(page.getByText("1 utilisateur", { exact: true })).toBeVisible();
  await page.getByLabel("Formule", { exact: true }).selectOption("paid");
  await expect(page).toHaveURL(/tier=paid/);
  await page.getByLabel("Patrimoine", { exact: true }).selectOption("with");
  await expect(page).toHaveURL(/assets=with/);
  await page
    .getByRole("link", { name: "alice@example.test", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "alice@example.test", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Tous les utilisateurs", exact: true })
    .click();
  await expect(page.getByRole("searchbox")).toHaveValue("ALICE");
  await expect(page.getByLabel("Formule", { exact: true })).toHaveValue("paid");
  await expect(page.getByLabel("Patrimoine", { exact: true })).toHaveValue(
    "with",
  );
  await page.getByRole("searchbox").fill("no-match");
  await page.getByRole("button", { name: "Rechercher", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Aucun utilisateur trouvé" }),
  ).toBeVisible();
  await page.goto("/admin/users?page=99");
  await expect(page.getByText("Page 2 sur 2")).toBeVisible();
  await expect(page).toHaveURL(/page=2$/);
  expect(state.errors).toEqual([]);
  expect(state.writes).toEqual([]);
});

test("detail shows raw holdings before prices, all portfolios, original purchase currencies and manual assets once", async ({
  page,
}) => {
  const state = await fixture(page);
  let release!: () => void;
  state.quoteDelay = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.goto("/admin/users?userId=2");
  await expect(
    page.getByRole("heading", { name: "alice@example.test" }),
  ).toBeVisible();
  await expect(
    page.getByRole("cell", { name: "MISSING", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("cell", { name: "23,419 USD", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Épargne de précaution" }),
  ).toHaveCount(1);
  release();
  const pea = page.getByRole("region", {
    name: "Portefeuille PEA",
    exact: true,
  });
  await expect(
    pea.getByRole("table").getByText("Sony Group", { exact: true }),
  ).toBeVisible();
  await expect(
    pea
      .getByRole("group", { name: "Valorisation du portefeuille" })
      .getByText("100,00 €", { exact: true }),
  ).toBeVisible();
  await expect(pea.getByText("Valeur connue · partielle")).toBeVisible();
  await expect(
    pea.getByRole("table").getByText("Indisponible", { exact: true }),
  ).toHaveCount(2);
  const inactive = page.getByRole("region", {
    name: "Portefeuille Long terme",
    exact: true,
  });
  await expect(
    inactive.getByRole("table").getByText("Fonds / ETF", { exact: true }),
  ).toBeVisible();
  await expect(inactive.getByText(/1\s700,00/)).toBeVisible();
  await expect(
    inactive.getByRole("cell", { name: "10 GBP", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Ce portefeuille ne contient aucun placement."),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Compte USD" })).toHaveCount(
    1,
  );
  await page.screenshot({
    path: ".context/admin-user-detail-desktop.png",
    fullPage: true,
  });
  state.detail.portfolios[0].stocks[0].shares = 4;
  await page.getByRole("button", { name: "Actualiser", exact: true }).click();
  await expect(
    pea
      .getByRole("group", { name: "Valorisation du portefeuille" })
      .getByText("200,00 €", { exact: true }),
  ).toBeVisible();
  expect(state.detailRequests).toBe(2);
  expect(state.writes).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("mobile list and deep-linked detail fit the screen; holdings table scrolls within its panel", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const state = await fixture(page);
  await page.goto("/admin/users?q=alice");
  await expect(page.getByText("1 utilisateur", { exact: true })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: ".context/admin-users-mobile.png",
    fullPage: true,
  });
  await page
    .getByRole("link", { name: "alice@example.test", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "alice@example.test" }),
  ).toBeVisible();
  await expect(
    page.getByRole("table").getByText("Sony Group", { exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: ".context/admin-user-detail-mobile.png",
    fullPage: true,
  });
  expect(state.errors).toEqual([]);
});

test("revoked access clears data and a failed load can be retried", async ({
  page,
}) => {
  const state = await fixture(page);
  await page.goto("/admin/users?userId=2");
  await expect(
    page.getByRole("table").getByText("Sony Group", { exact: true }),
  ).toBeVisible();
  state.denied = true;
  await page.getByRole("button", { name: "Actualiser", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Accès réservé aux administrateurs.",
  );
  await expect(
    page.getByRole("heading", { name: "alice@example.test" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("table").getByText("Sony Group", { exact: true }),
  ).toHaveCount(0);
  state.denied = false;
  state.unavailable = true;
  await page.getByRole("button", { name: "Actualiser", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Service indisponible",
  );
  state.unavailable = false;
  await page.getByRole("button", { name: "Actualiser", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "alice@example.test" }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Tous les utilisateurs", exact: true })
    .click();
  await expect(
    page.getByText("26 utilisateurs", { exact: true }),
  ).toBeVisible();
  state.denied = true;
  await page.getByRole("button", { name: "Actualiser", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Accès réservé aux administrateurs.",
  );
  await expect(
    page.getByText("alice@example.test", { exact: true }),
  ).toHaveCount(0);
});

test("changing users while a request is in flight never shows the previous user's response", async ({
  page,
}) => {
  const state = await fixture(page);
  let release!: () => void;
  state.detailDelay = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.goto("/admin/users?userId=2");
  await expect.poll(() => state.detailRequests).toBe(1);
  await page
    .getByRole("link", { name: "Tous les utilisateurs", exact: true })
    .click();
  await page
    .getByRole("link", { name: "bob@example.test", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "bob@example.test" }),
  ).toBeVisible();
  release();
  await expect(
    page.getByRole("heading", { name: "alice@example.test" }),
  ).toHaveCount(0);
  await expect(page.getByText("Aucun portefeuille enregistré.")).toBeVisible();
  await expect(page.getByText("Aucun actif manuel enregistré.")).toBeVisible();
  expect(state.errors).toEqual([]);
});

test("market and exchange-rate outages retain positions and explicitly incomplete valuations", async ({
  page,
}) => {
  const state = await fixture(page);
  state.ratesUnavailable = true;
  state.stale = true;
  await page.goto("/admin/users?userId=2");
  const pea = page.getByRole("region", {
    name: "Portefeuille PEA",
    exact: true,
  });
  await expect(
    pea.getByRole("table").getByText("Sony Group", { exact: true }),
  ).toBeVisible();
  await expect(pea.getByText("Taux de change indisponibles.")).toBeVisible();
  await expect(pea.getByText(/Cours ancien/)).toBeVisible();
  await expect(
    pea.getByRole("table").getByText("Indisponible", { exact: true }),
  ).toHaveCount(3);
  state.quotesUnavailable = true;
  // A fresh context has no earlier market cache to hide a complete outage.
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage))
      if (key.startsWith("folioma:")) localStorage.removeItem(key);
  });
  await page.reload();
  await expect(
    pea.getByRole("cell", { name: "SONY", exact: true }),
  ).toBeVisible();
  await expect(
    pea.getByRole("table").getByText("Indisponible", { exact: true }),
  ).toHaveCount(4);
  await expect(page.getByRole("heading", { name: "Compte USD" })).toBeVisible();
});

test("missing users, invalid links and ended sessions show useful states", async ({
  page,
}) => {
  const state = await fixture(page);
  state.notFound = true;
  await page.goto("/admin/users?userId=99999");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Utilisateur introuvable.",
  );
  await page.goto("/admin/users?userId=abc");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Identifiant utilisateur invalide.",
  );
  expect(state.detailRequests).toBe(1);
  await page.evaluate(() => localStorage.removeItem("folioma_auth"));
  // addInitScript authenticates full reloads, so test navigation in the current document.
  await page
    .getByRole("link", { name: "Tous les utilisateurs", exact: true })
    .click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Non connecté",
  );
});

test("a visitor without a session cannot open the admin page", async ({
  page,
}) => {
  await fixture(page, false);
  await page.goto("/admin/users");
  await expect(page).toHaveURL(/\/login$/);
});

test("portfolio boards scope their maps and allocations and allow read-only exploration", async ({
  page,
}) => {
  const state = await fixture(page);
  await page.goto("/admin/users?userId=2");
  const pea = page.getByRole("region", {
    name: "Portefeuille PEA",
    exact: true,
  });
  const longTerm = page.getByRole("region", {
    name: "Portefeuille Long terme",
    exact: true,
  });
  await expect(pea.locator(".treemap-cell")).toHaveCount(1);
  await expect(longTerm.locator(".treemap-cell")).toHaveCount(2);
  await expect(pea.locator(".treemap-cell")).toHaveAttribute(
    "aria-label",
    /Sony Group/,
  );
  await expect(pea.getByRole("complementary")).toContainText(
    "Répartition de la valeur connue uniquement.",
  );
  await expect(
    pea.getByRole("cell", { name: "MISSING", exact: true }),
  ).toBeVisible();
  const allocation = longTerm.getByRole("complementary");
  await expect(allocation).toContainText("88,2 %");
  await expect(allocation).toContainText("11,8 %");
  await longTerm
    .getByRole("button", { name: "Par catégorie", exact: true })
    .click();
  await longTerm.getByRole("button", { name: /^Crypto ·/ }).click();
  await expect(longTerm.locator(".treemap-cell")).toHaveCount(1);
  await longTerm.locator(".treemap-cell").click();
  const selection = longTerm.getByRole("region", {
    name: "Placement sélectionné",
  });
  await expect(selection).toContainText("Bitcoin");
  await expect(selection).toContainText("0,025");
  await expect(
    pea.getByRole("region", { name: "Placement sélectionné" }),
  ).toHaveCount(0);
  await longTerm
    .getByRole("button", { name: "Fermer le détail du placement" })
    .click();
  await expect(selection).toHaveCount(0);
  await longTerm
    .getByRole("button", { name: "Depuis l’achat", exact: true })
    .click();
  await expect(
    longTerm.getByRole("button", { name: "Depuis l’achat", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("button", { name: /Ajouter|Modifier|Supprimer/ }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Épargne de précaution" }),
  ).toHaveCount(1);
  expect(state.quoteRequests).toBe(1);
  expect(state.writes).toEqual([]);
  expect(state.errors).toEqual([]);
});

test.describe("mobile portfolio boards", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });

  test("support touch selection without overflowing the screen", async ({
    page,
  }) => {
    const state = await fixture(page);
    await page.goto("/admin/users?userId=2");
    const longTerm = page.getByRole("region", {
      name: "Portefeuille Long terme",
      exact: true,
    });
    await longTerm.getByRole("button", { name: /Bitcoin/ }).tap();
    await expect(
      longTerm.getByRole("region", { name: "Placement sélectionné" }),
    ).toContainText("Bitcoin");
    await longTerm
      .getByRole("button", { name: "Par catégorie", exact: true })
      .tap();
    await longTerm.getByRole("button", { name: /^Crypto ·/ }).tap();
    await expect(
      longTerm.getByRole("button", {
        name: "Retour aux catégories",
        exact: true,
      }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(state.writes).toEqual([]);
    expect(state.errors).toEqual([]);
  });
});
