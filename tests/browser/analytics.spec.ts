import { test, expect, type Page } from "@playwright/test";
import type {
  AnalyticsContext,
  AnalyticsEventInput,
  AnalyticsOverview,
  AnalyticsPageViewInput,
} from "@folioma/shared-types";
import { treemapFixture, treemapAuth } from "./treemap.fixture";

test.afterEach(async ({ page }) => {
  // Stop app requests, then finish local proxy responses before Playwright closes the context.
  await page.goto("about:blank");
  await page.unrouteAll({ behavior: "wait" });
});

async function fixture(page: Page, authenticated = false) {
  // These hostnames proxy local pages; dev live-reload sockets must stay local too.
  await page.routeWebSocket("**/*", () => {});
  const events: AnalyticsEventInput[] = [];
  const pageViews: AnalyticsPageViewInput[] = [];
  const pageViewHeaders: Array<Record<string, string>> = [];
  const choices: Array<{ analytics: boolean; marketing: boolean }> = [];
  const authBodies: Array<{ analytics?: AnalyticsContext; idToken?: string }> =
    [];
  let consentFailure = false;
  const errors: string[] = [];
  const metaRequests: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    if (
      /(^|\.)(facebook\.com|facebook\.net)$/.test(
        new URL(request.url()).hostname,
      )
    )
      metaRequests.push(request.url());
  });
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (["folioma.com", "app.folioma.com"].includes(url.hostname)) {
      const port = url.hostname === "folioma.com" ? 3103 : 3102;
      const response = await route.fetch({
        url: `http://127.0.0.1:${port}${url.pathname}${url.search}`,
      });
      return route.fulfill({ response });
    }
    if (url.hostname === "127.0.0.1" || url.hostname === "localhost")
      return route.continue();
    if (url.hostname === "connect.facebook.net")
      return route.fulfill({
        contentType: "text/javascript",
        body: "/* Meta is stubbed: no external collection. */",
      });
    return route.abort();
  });
  await treemapFixture(page, authenticated);
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({ json: treemapAuth.user }),
  );
  await page.route("**/api/integrations", (route) =>
    route.fulfill({ json: {
      premium: true,
      mcpUrl: "https://api.folioma.test/mcp",
      apiUrl: "https://api.folioma.test/api/v1",
      credentials: [],
      activity: [],
    } }),
  );
  await page.route("**/api/auth/{register,google}", async (route) => {
    authBodies.push(route.request().postDataJSON());
    return route.fulfill({
      status: 201,
      json: {
        user: treemapAuth.user,
        accessToken: "fixture",
        refreshToken: "fixture",
        expiresIn: 900,
      },
      headers: { "Access-Control-Allow-Origin": "*" },
    });
  });
  await page.route("**/api/analytics/**", async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS")
      return route.fulfill({
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers": "authorization,content-type",
          "Access-Control-Allow-Methods": "POST",
        },
      });
    const body = request.postDataJSON();
    if (request.url().endsWith("/page-views")) {
      pageViews.push(body);
      pageViewHeaders.push(await request.allHeaders());
      return route.fulfill({
        status: 204,
        headers: { "Access-Control-Allow-Origin": "*" },
      });
    }
    if (request.url().endsWith("/consent")) {
      choices.push(body);
      if (consentFailure)
        return route.fulfill({
          status: 503,
          json: { error: "offline" },
          headers: { "Access-Control-Allow-Origin": "*" },
        });
      return route.fulfill({
        json: {
          token: body.token ?? "consent-fixture",
          analytics: body.analytics,
          marketing: body.marketing,
          expiresAt: new Date(Date.now() + 180 * 86400000).toISOString(),
        },
        headers: { "Access-Control-Allow-Origin": "*" },
      });
    }
    events.push(body);
    return route.fulfill({
      status: 204,
      headers: { "Access-Control-Allow-Origin": "*" },
    });
  });
  return {
    events,
    pageViews,
    pageViewHeaders,
    choices,
    authBodies,
    errors,
    metaRequests,
    setConsentFailure: (value: boolean) => {
      consentFailure = value;
    },
  };
}
test("vitrine to app preserves consent and campaign; successful signup sends context without portfolio data", async ({
  page,
  context,
}) => {
  test.setTimeout(60_000);
  const state = await fixture(page);
  await page.goto(
    "https://folioma.com/fr?utm_source=ig&utm_campaign=Automne&campaign_id=campaign-123&adset_id=set-1&ad_id=ad-1&fbclid=real-test-click",
  );
  await expect(
    page.getByRole("dialog", { name: "Préférences de confidentialité" }),
  ).toBeVisible();
  expect(state.events).toHaveLength(0);
  expect(await page.locator("#folioma-meta-pixel").count()).toBe(0);
  await expect(
    page.getByLabel("Mesure publicitaire Meta", { exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Tout accepter", exact: true })
    .click();
  await expect
    .poll(() => state.events.filter((e) => e.name === "page_view").length)
    .toBe(1);
  await expect(page.locator("#folioma-meta-pixel")).toHaveCount(0);
  expect(state.choices.at(-1)).toMatchObject({
    analytics: true,
    marketing: false,
  });
  expect(
    (await context.cookies()).filter((cookie) =>
      ["_fbp", "_fbc"].includes(cookie.name),
    ),
  ).toHaveLength(0);
  expect(
    (await context.cookies()).find((c) => c.name === "folioma_consent")?.domain,
  ).toBe(".folioma.com");
  const navCta = page.locator(".navbar__cta");
  await expect(navCta).toHaveAttribute("href", "https://app.folioma.com/register");
  await expect(navCta).not.toHaveAttribute("target", "_blank");
  await navCta.click();
  // The first visit compiles the register page in the local Next dev server.
  await expect(page).toHaveURL("https://app.folioma.com/register", { timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Préférences de confidentialité", exact: true })).toHaveCount(0);
  await expect
    .poll(() => state.events.find((event) => event.name === "app_clicked"))
    .toMatchObject({ surface: "site", page: "/fr", label: "nav" });
  await expect(
    page.getByText("Créez votre compte", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // The Google status only changes once the page is hydrated; typing earlier is lost.
  await expect(page.getByRole("status")).toContainText("Continuez avec votre email");
  await page.getByPlaceholder("vous@exemple.com").fill("fixture@example.test");
  await page.locator('input[type="password"]').fill("correct-password");
  await page.getByRole("button", { name: "S'inscrire", exact: true }).click();
  await expect(page).toHaveURL(/dashboard/);
  await expect.poll(() => state.authBodies.length).toBe(1);
  expect(state.authBodies[0].analytics?.attribution?.campaignId).toBe(
    "campaign-123",
  );
  expect(state.authBodies[0].analytics?.attribution?.landingPage).toBe("/fr");
  expect(state.authBodies[0].analytics?.fbc).toBeUndefined();
  expect(state.authBodies[0].analytics?.fbp).toBeUndefined();
  await expect
    .poll(() =>
      state.events.some((e) => e.name === "view_changed" && e.view === "home"),
    )
    .toBe(true);
  await page.getByRole("button", { name: "Répartition", exact: true }).click();
  await expect
    .poll(() =>
      state.events.some(
        (e) => e.name === "view_changed" && e.view === "allocation",
      ),
    )
    .toBe(true);
  expect(
    state.events.every((event) => !JSON.stringify(event).includes("costBasis")),
  ).toBe(true);
  expect(state.events.every((event) => !event.page.includes("?"))).toBe(true);
  for (const [width, height] of [[1440, 900], [390, 844], [320, 640]]) {
    await page.setViewportSize({ width, height });
    const privacy = page.getByRole("button", {
      name: "Préférences de confidentialité",
      exact: true,
    });
    const account = page.getByRole("complementary").getByRole("button", {
      name: width < 1024 ? "Mon compte" : "Premium",
      exact: true,
    });
    await expect(privacy).toHaveCount(0);
    if (width < 1024) await page.getByRole("button", { name: "Ouvrir le menu", exact: true }).click();
    await account.scrollIntoViewIfNeeded();
    await expect(account).toBeInViewport();
    await account.click();
    await expect(page).toHaveURL("https://app.folioma.com/account");
    await expect(privacy).toBeInViewport();
    await expect(privacy).toHaveCSS("position", "static");
    await page.screenshot({ path: `.context/consent-account-page-${width}.png`, animations: "disabled" });
    await privacy.click();
    const dialog = page.getByRole("dialog", { name: "Préférences de confidentialité" });
    await expect(dialog.getByLabel("Mesure d’audience", { exact: true })).toBeChecked();
    await dialog.getByRole("button", { name: "Enregistrer mes choix", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(privacy).toBeFocused();
    await page.getByRole("button", { name: "Retour au tableau de bord", exact: true }).click();
    await expect(page).toHaveURL("https://app.folioma.com/dashboard");
    await expect(privacy).toHaveCount(0);
  }
  expect(state.metaRequests).toEqual([]);
  expect(state.errors).toEqual([]);
});
test("Google signup and checkout carry campaign consent without browser conversion events", async ({
  page,
}) => {
  const state = await fixture(page);
  await page.addInitScript(() => {
    let onCredential: (response: { credential: string }) => void = () => {};
    Object.assign(window, {
      google: {
        accounts: {
          id: {
            initialize(config: { callback: typeof onCredential }) {
              onCredential = config.callback;
            },
            renderButton(element: HTMLElement) {
              const button = document.createElement("button");
              button.textContent = "Continuer avec Google";
              button.onclick = () =>
                onCredential({ credential: "google-fixture-token" });
              element.append(button);
            },
          },
        },
      },
    });
  });
  await page.goto(
    "https://folioma.com/fr?utm_source=fb&utm_campaign=Google&campaign_id=campaign-google",
  );
  await page
    .getByRole("button", { name: "Tout accepter", exact: true })
    .click();
  // The first page view is tracked once the consent is saved and the attribution cookie written.
  await expect
    .poll(() => state.events.some((event) => event.name === "page_view"))
    .toBe(true);
  await page.goto("https://app.folioma.com/register");
  await page.getByRole("button", { name: "Continuer avec Google" }).click();
  await expect(page).toHaveURL(/dashboard/);
  expect(state.authBodies[0].idToken).toBe("google-fixture-token");
  expect(state.authBodies[0].analytics?.attribution?.campaignId).toBe(
    "campaign-google",
  );
  await expect
    .poll(() => state.events.some((event) => event.name === "signup_started"))
    .toBe(true);
  const checkouts: Array<{ analytics?: AnalyticsContext }> = [];
  await page.route("**/api/stripe/subscription", (route) =>
    route.fulfill({
      json: { tier: "free", status: null },
      headers: { "Access-Control-Allow-Origin": "*" },
    }),
  );
  await page.route("**/api/stripe/create-checkout", (route) => {
    checkouts.push(route.request().postDataJSON());
    return route.fulfill({
      json: { sessionUrl: "https://checkout.stripe.com/c/pay-fixture" },
      headers: { "Access-Control-Allow-Origin": "*" },
    });
  });
  await page.route("https://checkout.stripe.com/c/pay-fixture", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<p>Checkout de test</p>",
    }),
  );
  await page.goto("https://app.folioma.com/pricing");
  const pixelCalls = await page.evaluate(() => {
    const pixel = (window as unknown as { fbq?: { queue?: unknown[][] } }).fbq;
    return pixel?.queue ?? [];
  });
  expect(
    pixelCalls.some((call) =>
      ["CompleteRegistration", "Purchase"].includes(String(call[1])),
    ),
  ).toBe(false);
  await page.getByRole("button", { name: "Passer en Premium — 4,99 €/mois" }).click();
  await expect(page).toHaveURL("https://checkout.stripe.com/c/pay-fixture");
  expect(checkouts).toHaveLength(1);
  expect(checkouts[0].analytics?.attribution?.campaignId).toBe(
    "campaign-google",
  );
  expect(state.errors).toEqual([]);
});
test("audience consent and revocation work without advertising tracking including after reload", async ({
  page,
}) => {
  const state = await fixture(page);
  await page.goto("https://folioma.com/fr");
  await page.getByRole("button", { name: "Tout refuser", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  expect(state.events).toHaveLength(0);
  await expect(page.locator("#folioma-meta-pixel")).toHaveCount(0);
  await page
    .getByRole("button", {
      name: "Préférences de confidentialité",
      exact: true,
    })
    .click();
  await expect(page.getByLabel("Mesure d’audience", { exact: true })).not.toBeChecked();
  await expect(page.getByLabel("Mesure publicitaire Meta", { exact: true })).toHaveCount(0);
  await page.getByLabel("Mesure d’audience", { exact: true }).check();
  await page.getByRole("button", { name: "Enregistrer mes choix" }).click();
  await expect.poll(() => state.events.length).toBe(1);
  await expect(page.locator("#folioma-meta-pixel")).toHaveCount(0);
  await page
    .getByRole("button", {
      name: "Préférences de confidentialité",
      exact: true,
    })
    .click();
  state.setConsentFailure(true);
  await page.getByRole("button", { name: "Tout refuser", exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "suivi détaillé est suspendu",
  );
  const before = state.events.length;
  state.setConsentFailure(false);
  await page.reload();
  await expect.poll(() => state.choices.length).toBeGreaterThan(3);
  expect(state.events.length).toBe(before);
  expect(state.choices.at(-1)).toMatchObject({
    analytics: false,
    marketing: false,
  });
  await page.goto("https://app.folioma.com/register");
  await page.getByPlaceholder("vous@exemple.com").fill("refused@example.test");
  await page.locator('input[type="password"]').fill("correct-password");
  await page.getByRole("button", { name: "S'inscrire", exact: true }).click();
  await expect(page).toHaveURL(/dashboard/);
  expect(state.authBodies.at(-1)?.analytics).toEqual({
    consentToken: "consent-fixture",
  });
  expect(state.events).toHaveLength(before);
});

for (const [surface, url] of [
  ["site", "https://folioma.com/fr"],
  ["app", "https://app.folioma.com/login"],
] as const) {
  test(`${surface} consent banner and preferences fit desktop and small phones`, async ({ page }) => {
    const state = await fixture(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const [width, height] of [[1440, 900], [390, 844], [320, 640]]) {
      await page.setViewportSize({ width, height });
      await page.goto(url);
      const dialog = page.getByRole("dialog", { name: "Préférences de confidentialité" });
      await expect(dialog.getByRole("heading", { name: "Aidez-nous à améliorer Folioma" })).toBeVisible();
      await expect(dialog.getByRole("checkbox")).toHaveCount(0);
      await expect(dialog.getByRole("button", { name: "Enregistrer mes choix" })).toHaveCount(0);
      const bounds = await dialog.boundingBox();
      expect(bounds).not.toBeNull();
      expect(bounds!.width).toBeLessThanOrEqual(960);
      expect(Math.abs(bounds!.x + bounds!.width / 2 - width / 2)).toBeLessThan(1);
      expect(bounds!.y).toBeGreaterThanOrEqual(0);
      expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(height);
      const accept = dialog.getByRole("button", { name: "Tout accepter", exact: true });
      const reject = dialog.getByRole("button", { name: "Tout refuser", exact: true });
      const acceptBox = (await accept.boundingBox())!;
      const rejectBox = (await reject.boundingBox())!;
      expect(acceptBox.height).toBeGreaterThanOrEqual(44);
      expect(rejectBox.height).toBe(acceptBox.height);
      expect(Math.abs(acceptBox.width - rejectBox.width)).toBeLessThan(1);
      for (const button of [accept, reject]) {
        await expect(button).toBeInViewport();
        expect(await button.evaluate((element) => {
          const rect = element.getBoundingClientRect();
          return element.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
        })).toBe(true);
      }
      expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: `.context/consent-${surface}-${width}-banner.png`, animations: "disabled" });
      await dialog.getByRole("button", { name: "Personnaliser", exact: true }).click();
      await expect(dialog.getByLabel("Mesure d’audience", { exact: true })).not.toBeChecked();
      const save = dialog.getByRole("button", { name: "Enregistrer mes choix", exact: true });
      await save.scrollIntoViewIfNeeded();
      await expect(save).toBeInViewport();
      expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
      await page.screenshot({ path: `.context/consent-${surface}-${width}-preferences.png`, animations: "disabled" });
    }
    expect(state.choices).toEqual([]);
    expect(state.events).toEqual([]);
    expect(state.metaRequests).toEqual([]);
    expect(state.errors).toEqual([]);
  });
}

test("customized consent works by keyboard, waits for saving, and restores saved choices", async ({ page }) => {
  const state = await fixture(page, true);
  let releaseConsent = () => {};
  const pendingConsent = new Promise<void>((resolve) => { releaseConsent = resolve; });
  await page.route("**/api/analytics/consent", async (route) => {
    await pendingConsent;
    await route.fallback();
  });
  await page.goto("/account");
  const dialog = page.getByRole("dialog", { name: "Préférences de confidentialité" });
  const customize = dialog.getByRole("button", { name: "Personnaliser", exact: true });
  await customize.focus();
  await page.keyboard.press("Enter");
  const audience = dialog.getByRole("checkbox", { name: "Mesure d’audience", exact: true });
  await audience.focus();
  await page.keyboard.press("Space");
  await expect(audience).toBeChecked();
  const save = dialog.getByRole("button", { name: "Enregistrer mes choix", exact: true });
  await save.focus();
  await page.keyboard.press("Enter");
  await expect(dialog.getByRole("status")).toHaveText("Enregistrement de votre choix…");
  for (const button of await dialog.getByRole("button").all()) await expect(button).toBeDisabled();
  await expect(audience).toBeDisabled();
  expect(state.events).toEqual([]);
  releaseConsent();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => state.events.length).toBe(1);
  expect(state.choices).toEqual([{ analytics: true, marketing: false }]);
  const privacy = page.getByRole("button", { name: "Préférences de confidentialité", exact: true });
  await expect(privacy).toBeFocused();
  await expect(privacy).toHaveText("Confidentialité");
  await page.reload();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => state.events.length).toBe(2);
  await privacy.focus();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeFocused();
  await expect(audience).toBeChecked();
  await audience.focus();
  await page.keyboard.press("Space");
  await save.focus();
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(privacy).toBeFocused();
  expect(state.choices.at(-1)).toMatchObject({ analytics: false, marketing: false });
  await page.reload();
  await expect(dialog).toHaveCount(0);
  expect(state.events).toHaveLength(2);
  expect(state.errors).toEqual([]);
});

test("English consent copy and saved preferences stay localized", async ({ page }) => {
  const state = await fixture(page);
  await page.goto("https://folioma.com/en");
  const dialog = page.getByRole("dialog", { name: "Privacy choices" });
  await expect(dialog.getByRole("heading", { name: "Help us improve Folioma" })).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Privacy policy" })).toHaveAttribute("href", "https://folioma.com/en/privacy");
  await dialog.getByRole("button", { name: "Accept all", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => state.events.length).toBe(1);
  const privacy = page.getByRole("button", { name: "Privacy choices", exact: true });
  await expect(privacy).toHaveText("Privacy");
  await privacy.click();
  await expect(dialog.getByRole("checkbox", { name: "Audience measurement" })).toBeChecked();
  await expect(dialog.getByRole("checkbox", { name: "Meta advertising measurement" })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Reject all", exact: true }).click();
  expect(state.choices.at(-1)).toMatchObject({ analytics: false, marketing: false });
  expect(state.errors).toEqual([]);
});

test("anonymous page views work before consent and after refusal without credentials", async ({ page, context }) => {
  const state = await fixture(page, true);
  await page.goto("https://folioma.com/fr?utm_source=private-campaign&token=secret#private");
  await expect.poll(() => state.pageViews.length).toBe(1);
  expect(state.pageViews).toEqual([{ surface: "site", page: "/fr" }]);
  expect(await context.cookies()).toEqual([]);
  expect(state.events).toEqual([]);
  expect(state.metaRequests).toEqual([]);

  await page.getByRole("button", { name: "Tout accepter", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect.poll(() => state.events.length).toBe(1);
  expect(state.pageViews).toHaveLength(1);
  await page.getByRole("button", { name: "Préférences de confidentialité", exact: true }).click();
  await page.getByRole("button", { name: "Tout refuser", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await expect.poll(() => state.pageViews.length).toBe(2);
  expect(state.events).toHaveLength(1);
  expect((await context.cookies()).map((cookie) => cookie.name)).toEqual(["folioma_consent"]);

  await page.goto("https://app.folioma.com/dashboard");
  await expect.poll(() => state.pageViews.length).toBe(3);
  expect(state.pageViews.at(-1)).toEqual({ surface: "web", page: "/dashboard" });
  await page.getByRole("button", { name: "Répartition", exact: true }).click();
  await expect.poll(() => state.pageViews.length).toBe(4);
  await expect(page).toHaveURL("https://app.folioma.com/dashboard");
  expect(state.pageViews.at(-1)).toEqual({ surface: "web", page: "/dashboard" });
  await page.getByRole("button", { name: "Répartition", exact: true }).click();
  await page.getByRole("button", { name: "Aperçu", exact: true }).click();
  await expect.poll(() => state.pageViews.length).toBe(5);
  await page.getByRole("complementary").getByRole("button", { name: "Premium", exact: true }).click();
  await expect(page).toHaveURL("https://app.folioma.com/account");
  await expect.poll(() => state.pageViews.length).toBe(6);
  await page.getByRole("button", { name: "Retour au tableau de bord", exact: true }).click();
  await expect.poll(() => state.pageViews.length).toBe(7);
  expect(state.pageViews.at(-1)).toEqual({ surface: "web", page: "/dashboard" });
  for (const headers of state.pageViewHeaders) {
    expect(headers).not.toHaveProperty("authorization");
    expect(headers).not.toHaveProperty("cookie");
    expect(headers).not.toHaveProperty("referer");
  }
  expect(state.events).toHaveLength(1);
  expect(state.metaRequests).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("anonymous counting covers every public page and app screen after refusal", async ({ page }) => {
  const state = await fixture(page, true);
  await page.route("**/api/goals/*", (route) => route.fulfill({ json: null }));
  await page.route("**/api/contributions/*", (route) => route.fulfill({ json: [] }));
  await page.route("**/oauth/interaction/private-request", (route) => route.fulfill({
    json: { clientName: "Assistant de test", writeRequested: false },
  }));
  const expected: AnalyticsPageViewInput[] = [];
  const expectPage = async (surface: "site" | "web", path: string) => {
    expected.push({ surface, page: path });
    await expect.poll(() => state.pageViews).toEqual(expected);
  };
  await page.goto("https://folioma.com/fr");
  await expectPage("site", "/fr");
  await page.getByRole("button", { name: "Tout refuser", exact: true }).click();
  for (const path of ["/fr/fonctionnalites", "/fr/faq", "/fr/guide", "/fr/confidentialite"]) {
    await page.locator(`.footer__links a[href="${path}"]`).click();
    await expectPage("site", path);
  }
  await page.locator(".navbar__logo").click();
  await expectPage("site", "/fr");
  await page.locator("header").getByRole("link", { name: "English", exact: true }).click();
  await expectPage("site", "/en");
  for (const path of ["/en/features", "/en/faq", "/en/guide", "/en/privacy"]) {
    await page.locator(`.footer__links a[href="${path}"]`).click();
    await expectPage("site", path);
  }
  for (const path of ["/login", "/register", "/pricing", "/account", "/share?token=fixture", "/connect?request=private-request"]) {
    await page.goto(`https://app.folioma.com${path}`);
    await expectPage("web", path.split("?")[0]);
  }
  // The root redirect counts the destination once, then each dashboard screen once.
  await page.goto("https://app.folioma.com/");
  await expect(page).toHaveURL("https://app.folioma.com/dashboard");
  await expectPage("web", "/dashboard");
  const sidebar = page.getByRole("complementary");
  for (const name of ["Portefeuille", "Patrimoine", "Treemap", "Répartition", "Rendement Crypto", "Historique", "Dividendes", "Simulation", "Aperçu"]) {
    await sidebar.getByRole("button", { name, exact: true }).click();
    await expectPage("web", "/dashboard");
    await expect(page).toHaveURL("https://app.folioma.com/dashboard");
  }
  await sidebar.getByRole("button", { name: "Portefeuille", exact: true }).click();
  await expectPage("web", "/dashboard");
  await page.getByRole("button", { name: "Importer", exact: true }).click();
  await expectPage("web", "/dashboard");
  expect(state.events).toEqual([]);
  expect(state.metaRequests).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("an unavailable anonymous counter does not interrupt navigation or retry", async ({ page }) => {
  const state = await fixture(page);
  let attempts = 0;
  await page.route("**/api/analytics/page-views", (route) => {
    attempts += 1;
    return route.abort();
  });
  await page.goto("https://folioma.com/fr");
  await page.getByRole("button", { name: "Tout refuser", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Préférences de confidentialité", exact: true })).toBeVisible();
  expect(attempts).toBe(1);
  expect(state.events).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("admin overview is readable on desktop and phone and displays denied access", async ({
  page,
}) => {
  const state = await fixture(page, true);
  const data: AnalyticsOverview = {
    period: 30,
    startDate: "2026-09-24",
    endDate: "2026-10-23",
    trackingStartedAt: "2026-10-01T00:00:00Z",
    pageViewsStartedAt: "2026-10-12T00:00:00Z",
    totals: {
      pageViews: 4230,
      signups: 126,
      visitors: 1620,
      activeUsers: 284,
      premiumActive: 42,
      newSubscriptions: 18,
    },
    revenue: [{ currency: "EUR", amount: 415.8 }],
    daily: Array.from({ length: 30 }, (_, i) => ({
      day: new Date(Date.UTC(2026, 8, 24 + i)).toISOString().slice(0, 10),
      pageViews: i < 18 ? 0 : 180 + i * 3,
      signups: 2 + (i % 8),
      visitors: 25 + i * 2,
      activeUsers: 12 + (i % 14),
    })),
    pages: [
      { label: "web:/dashboard:portfolio", count: 712 },
      { label: "web:/dashboard:allocation", count: 438 },
      { label: "site:/fr", count: 326 },
    ],
    transitions: [
      { label: "site:/fr → web:/register", count: 126 },
      { label: "web:/dashboard:home → web:/dashboard:portfolio", count: 110 },
    ],
    ctaClicks: [
      { label: "hero", clicks: 240, arrivals: 190, signups: 61 },
      { label: "nav", clicks: 95, arrivals: 70, signups: 18 },
    ],
    aiAcquisition: [{ source: "chatgpt", landingPage: "/fr/suivi-portefeuille-pea-etf", visitors: 14, signups: 9, activations: 6, firstPayments: 1, matureSignups: 7, activatedWithin7Days: 5, paidWithin7Days: 1 }],
    campaigns: [
      {
        source: "ig",
        campaign: "Automne · 123",
        adset: "Investisseurs · 456",
        ad: "Treemap · 789",
        visitors: 980,
        signups: 81,
        subscriptions: 13,
      },
      {
        source: "fb",
        campaign: "Découverte · 246",
        adset: "Épargne · 357",
        ad: "Portefeuille · 468",
        visitors: 370,
        signups: 28,
        subscriptions: 5,
      },
    ],
    activationFunnel: {
      visitors: 1620,
      signups: 109,
      activated: 74,
      mature: false,
    },
    premiumFunnel: { signups: 109, paid: 18, mature: false },
    retention: [
      { day: 1, eligible: 92, returned: 55 },
      { day: 7, eligible: 61, returned: 28 },
    ],
    meta: {
      enabled: false,
      configured: true,
      testMode: true,
      pending: 2,
      accepted: 127,
      failed: 0,
      lastAcceptedAt: "2026-10-23T16:20:00Z",
    },
  };
  let denied = false;
  await page.route("**/api/admin/analytics**", (route) =>
    route.fulfill({
      status: denied ? 403 : 200,
      json: denied ? { error: "Accès réservé aux administrateurs." } : data,
      headers: { "Access-Control-Allow-Origin": "*" },
    }),
  );
  await page.goto("/admin/analytics");
  await expect(page.getByRole("link", { name: "Utilisateurs", exact: true })).toHaveAttribute("href", "/admin/users");
  await page.getByRole("button", { name: "Tout refuser", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Audience et conversions" }),
  ).toBeVisible();
  await expect(page.getByText("Automne · 123", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Clics par bouton" })).toBeVisible();
  await expect(page.getByText("Hero", { exact: true })).toBeVisible();
  const ai = page.getByRole("region", { name: "Acquisition par assistant IA" });
  await expect(ai.getByRole("rowheader", { name: "ChatGPT" })).toBeVisible();
  await expect(ai.getByRole("columnheader", { name: "Premiers actifs", exact: true })).toBeVisible();
  await expect(ai.getByRole("cell", { name: "6", exact: true })).toBeVisible();
  await expect(ai.getByText("5 / 7 · 71,4 %", { exact: true })).toBeVisible();
  await expect(ai.getByText("2 en observation", { exact: true })).toBeVisible();
  await expect(page.getByText("Pages vues sans cookies", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("4 230", { exact: true })).toBeVisible();
  expect(state.pageViews).toEqual([]);
  await expect(
    page.getByRole("heading", { name: "Réception des conversions Meta" }),
  ).toHaveCount(0);
  await expect(
    page.getByText("Jeton serveur à configurer", { exact: true }),
  ).toHaveCount(0);
  await expect(page.locator("canvas")).toBeVisible();
  await page.screenshot({
    path: ".context/analytics-dashboard-overview.png",
  });
  await ai.screenshot({ path: ".context/analytics-ai-acquisition.png" });
  await page.setViewportSize({ width: 1440, height: 2400 });
  await page.screenshot({
    path: ".context/analytics-dashboard.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: ".context/analytics-dashboard-mobile.png",
    fullPage: true,
  });
  await page.getByRole("heading", { name: "Audience et inscriptions", exact: true }).evaluate((element) => element.closest("section")?.scrollIntoView({ block: "start" }));
  await page.screenshot({ path: ".context/analytics-audience-390.png" });
  await page.setViewportSize({ width: 320, height: 640 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("heading", { name: "Audience et inscriptions", exact: true }).evaluate((element) => element.closest("section")?.scrollIntoView({ block: "start" }));
  await page.screenshot({ path: ".context/analytics-dashboard-320.png", fullPage: true });
  await page.mouse.move(250, 600);
  await page.mouse.wheel(0, 4000);
  await expect
    .poll(() => page.evaluate(() => document.scrollingElement?.scrollTop ?? 0))
    .toBeGreaterThan(0);
  await page
    .getByRole("heading", { name: "Retour des nouveaux utilisateurs" })
    .scrollIntoViewIfNeeded();
  await expect(
    page.getByRole("heading", { name: "Retour des nouveaux utilisateurs" }),
  ).toBeInViewport();
  denied = true;
  await page.getByLabel("Période", { exact: true }).selectOption("7");
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Accès réservé",
  );
  await expect(page.getByText("Automne · 123", { exact: true })).toHaveCount(0);
  expect(state.errors).toEqual([]);
});


test("AI guide attribution survives internal navigation and the app subdomain", async ({ page }) => {
  const state = await fixture(page);
  await page.goto("https://folioma.com/fr/suivi-portefeuille-pea-etf?utm_source=chatgpt.com&prompt=private");
  expect(state.events).toHaveLength(0);
  await page.getByRole("button", { name: "Tout accepter", exact: true }).click();
  await expect.poll(() => state.events.length).toBe(1);
  expect(state.events[0].attribution).toMatchObject({ source: "chatgpt.com", landingPage: "/fr/suivi-portefeuille-pea-etf" });
  await page.locator('.guide-links a[href="/fr/portefeuille-chatgpt-claude"]').click();
  await expect(page).toHaveURL("https://folioma.com/fr/portefeuille-chatgpt-claude");
  await page.locator('main a[data-cta="page_cta"]').click();
  await expect(page).toHaveURL("https://app.folioma.com/register");
  await expect(page.getByRole("status")).toContainText("Continuez avec votre email");
  await page.getByPlaceholder("vous@exemple.com").fill("ai-fixture@example.test");
  await page.locator('input[type="password"]').fill("correct-password");
  await page.getByRole("button", { name: "S'inscrire", exact: true }).click();
  await expect.poll(() => state.authBodies.length).toBe(1);
  expect(state.authBodies[0].analytics?.attribution).toMatchObject({ source: "chatgpt.com", landingPage: "/fr/suivi-portefeuille-pea-etf" });
  expect(JSON.stringify(state.events)).not.toContain("private");
  expect(state.errors).toEqual([]);
});

test("refusing consent on an AI guide leaves no source or landing cookie", async ({ page, context }) => {
  const state = await fixture(page);
  await page.goto("https://folioma.com/fr/import-portefeuille-pdf-csv?utm_source=claude.ai");
  await page.getByRole("button", { name: "Tout refuser", exact: true }).click();
  await page.reload();
  expect(state.events).toEqual([]);
  expect((await context.cookies()).find((cookie) => cookie.name === "folioma_attribution")).toBeUndefined();
  await page.locator('main a[data-cta="page_cta"]').first().click();
  await expect(page).toHaveURL("https://app.folioma.com/register");
  await expect(page.getByRole("status")).toContainText("Continuez avec votre email");
  await expect(page.getByRole("dialog", { name: "Préférences de confidentialité" })).toHaveCount(0);
  expect((await context.cookies()).find((cookie) => cookie.name === "folioma_attribution")).toBeUndefined();
  expect(state.events).toEqual([]);
  expect(state.errors).toEqual([]);
});
