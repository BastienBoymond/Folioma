import { test, expect, type Page } from "@playwright/test";
import { treemapFixture, treemapAuth } from "./treemap.fixture";

async function fixture(
  page: Page,
  tier: "anonymous" | "free" | "paid" = "anonymous",
  expired = false,
) {
  const { errors } = await treemapFixture(page, false);
  if (tier !== "anonymous") {
    await page.addInitScript(
      ({ auth, expired }) => {
        if (!location.href.startsWith("http")) return;
        localStorage.setItem(
          "folioma_auth",
          JSON.stringify({
            ...auth,
            tokens: {
              ...auth.tokens,
              expiresAt: expired ? 0 : Date.now() + 3600000,
            },
          }),
        );
      },
      {
        auth: { ...treemapAuth, user: { ...treemapAuth.user, tier } },
        expired,
      },
    );
  }
  const state = {
    tier: tier === "paid" ? "paid" : "free",
    subscriptionError: false,
    checkoutError: false,
    subscriptionCalls: 0,
    checkouts: 0,
    authCalls: [] as string[],
    errors,
  };
  await page.route("https://accounts.google.com/gsi/client", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `(() => {
      let receive;
      window.google = { accounts: { id: {
        initialize(config) { receive = config.callback; },
        renderButton(element, config) {
          const button = document.createElement('button');
          button.textContent = 'Continuer avec Google';
          button.style.cssText = 'width:' + config.width + 'px;min-height:44px';
          button.onclick = () => receive({ credential: 'premium-google-fixture' });
          element.replaceChildren(button);
        }
      } } };
    })();`,
    }),
  );
  await page.route("**/api/auth/{register,login,google}", (route) => {
    state.authCalls.push(new URL(route.request().url()).pathname);
    return route.fulfill({
      json: {
        accessToken: "premium-fixture",
        refreshToken: "fixture",
        expiresIn: 3600,
        user: { id: 1, email: "client@example.test", tier: state.tier },
      },
    });
  });
  await page.route("**/api/auth/refresh", (route) =>
    route.fulfill({ status: 401, json: { error: "Session expirée" } }),
  );
  await page.route("**/api/stripe/subscription", (route) => {
    state.subscriptionCalls++;
    return route.fulfill({
      status: state.subscriptionError ? 503 : 200,
      json: state.subscriptionError
        ? { error: "Indisponible" }
        : { tier: state.tier, status: state.tier === "paid" ? "active" : null },
    });
  });
  await page.route("**/api/stripe/create-checkout", (route) => {
    state.checkouts++;
    return route.fulfill({
      status: state.checkoutError ? 503 : 200,
      json: state.checkoutError
        ? { error: "Indisponible" }
        : { sessionUrl: "https://checkout.stripe.com/c/premium-fixture" },
    });
  });
  await page.route("https://checkout.stripe.com/c/premium-fixture", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<h1>Paiement de démonstration</h1>",
    }),
  );
  return state;
}

test("visitors can understand the offer and ETF limits before registering, on desktop and phones", async ({
  page,
}) => {
  const state = await fixture(page);
  await page.goto("/pricing");
  const offer = page.getByRole("complementary", { name: "Offre Premium" });
  await expect(
    offer.getByRole("link", { name: "Créer mon compte pour continuer" }),
  ).toHaveAttribute("href", "/register?redirect=%2Fpricing");
  await expect(offer.getByText("4,99 €", { exact: true })).toBeVisible();
  await expect(offer.getByRole("link", { name: "Créer mon compte pour continuer" })).toBeInViewport();
  await expect(page.getByText(/L’analyse peut être partielle/)).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Continuer gratuitement", exact: true }),
  ).toHaveAttribute("href", "/register");
  await page.screenshot({
    path: ".context/premium-offer-desktop.png",
    fullPage: true,
  });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await expect(
      offer.getByRole("link", { name: "Créer mon compte pour continuer" }),
    ).toBeInViewport();
    if (width === 390)
      await page.screenshot({
        path: ".context/premium-offer-mobile.png",
        fullPage: true,
      });
  }
  expect(state.subscriptionCalls).toBe(0);
  expect(state.checkouts).toBe(0);
  expect(state.errors).toEqual([]);
});

test("Premium intent survives auth-page switches and email registration without automatically charging", async ({
  page,
}) => {
  const state = await fixture(page);
  await page.goto("/pricing");
  await page
    .getByRole("link", { name: "Créer mon compte pour continuer" })
    .click();
  await expect(page).toHaveURL(/\/register\?redirect=%2Fpricing$/);
  await expect(
    page.getByText(/L’inscription ne déclenche aucun paiement/),
  ).toBeVisible();
  await page.getByRole("link", { name: "Se connecter", exact: true }).click();
  await expect(page).toHaveURL(/\/login\?redirect=%2Fpricing$/);
  await page.getByRole("link", { name: "S'inscrire", exact: true }).click();
  await expect(page).toHaveURL(/\/register\?redirect=%2Fpricing$/);
  await page.getByLabel("Email", { exact: true }).fill("client@example.test");
  await page.getByLabel("Mot de passe", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "S'inscrire", exact: true }).click();
  await expect(page).toHaveURL(/\/pricing$/);
  await expect(
    page.getByRole("button", { name: "Passer en Premium — 4,99 €/mois" }),
  ).toBeVisible();
  expect(state.authCalls).toEqual(["/api/auth/register"]);
  expect(state.checkouts).toBe(0);
  await expect(
    page.getByRole("link", { name: "Continuer gratuitement", exact: true }),
  ).toHaveAttribute("href", "/dashboard");
  expect(state.errors).toEqual([]);
});

for (const mode of ["login", "register"]) {
  test(`Google ${mode} returns to the Premium offer without starting checkout`, async ({
    page,
  }) => {
    const state = await fixture(page);
    await page.goto(`/${mode}?redirect=%2Fpricing`);
    await page
      .getByRole("button", { name: "Continuer avec Google", exact: true })
      .click();
    await expect(page).toHaveURL(/\/pricing$/);
    await expect(
      page.getByRole("button", { name: "Passer en Premium — 4,99 €/mois" }),
    ).toBeVisible();
    expect(state.authCalls).toEqual(["/api/auth/google"]);
    expect(state.checkouts).toBe(0);
    expect(state.errors).toEqual([]);
  });
}

test("subscribers see subscription management instead of another purchase", async ({
  page,
}) => {
  const state = await fixture(page, "paid");
  await page.goto("/pricing");
  await expect(page.getByText("Vous êtes déjà Premium !")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Gérer mon abonnement" }),
  ).toHaveAttribute("href", "/account");
  await expect(
    page.getByRole("button", { name: /Passer en Premium/ }),
  ).toHaveCount(0);
  expect(state.checkouts).toBe(0);
  expect(state.errors).toEqual([]);
});

test("failed subscription checks block purchase and checkout failures can be retried explicitly", async ({
  page,
}) => {
  const state = await fixture(page, "free");
  state.subscriptionError = true;
  await page.goto("/pricing");
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Impossible de vérifier votre abonnement",
  );
  await expect(
    page.getByRole("button", { name: /Passer en Premium/ }),
  ).toHaveCount(0);
  state.subscriptionError = false;
  await page.getByRole("button", { name: "Réessayer", exact: true }).click();
  state.checkoutError = true;
  await page
    .getByRole("button", { name: "Passer en Premium — 4,99 €/mois" })
    .click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Le paiement est indisponible",
  );
  state.checkoutError = false;
  await page
    .getByRole("button", { name: "Passer en Premium — 4,99 €/mois" })
    .click();
  await expect(page).toHaveURL("https://checkout.stripe.com/c/premium-fixture");
  expect(state.checkouts).toBe(2);
  expect(state.errors).toEqual([]);
});

test("expired sessions recover through login with the Premium destination retained", async ({
  page,
}) => {
  const state = await fixture(page, "free", true);
  await page.goto("/pricing");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Votre session a expiré");
  await expect(
    page.getByRole("link", { name: "J’ai déjà un compte" }),
  ).toHaveAttribute("href", "/login?redirect=%2Fpricing");
  expect(state.checkouts).toBe(0);
  expect(state.errors).toEqual([]);
});

for (const [name, redirect] of [
  ["external URL", "https://attacker.invalid"],
  ["network path", "//attacker.invalid"],
  ["backslash", "/\\attacker.invalid"],
  ["control character", "/\n/attacker.invalid"],
] as const) {
  test(`registration rejects a return destination containing ${name}`, async ({ page }) => {
    const state = await fixture(page);
    await page.goto(`/register?redirect=${encodeURIComponent(redirect)}`);
    await expect(
      page.getByRole("link", { name: "Se connecter", exact: true }),
    ).toHaveAttribute("href", "/login");
    await page.getByLabel("Email", { exact: true }).fill("client@example.test");
    await page
      .getByLabel("Mot de passe", { exact: true })
      .fill("test-password");
    await page.getByRole("button", { name: "S'inscrire", exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    expect(state.checkouts).toBe(0);
    expect(state.errors).toEqual([]);
  });
}
