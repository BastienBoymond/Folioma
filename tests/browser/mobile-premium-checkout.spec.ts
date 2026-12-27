import { test, expect } from "@playwright/test";
import { exposureFixture } from "./exposure.fixture";
import { navigateDashboard } from "./navigation";

for (const width of [1440, 390, 320]) {
  test(`free users hit a contextual paywall and explicitly open checkout at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 844 });
    const { state, errors } = await exposureFixture(page, { paid: false });
    let checkouts = 0;
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/api/stripe/create-checkout", async route => {
      checkouts++;
      await pending;
      await route.fulfill({ json: { sessionUrl: "https://checkout.stripe.com/c/premium-fixture" } });
    });
    await page.route("https://checkout.stripe.com/c/premium-fixture", route => route.fulfill({ contentType: "text/html", body: "<h1>Paiement de démonstration</h1>" }));
    await page.goto("/dashboard");
    await navigateDashboard(page, "Répartition");
    const tab = page.getByRole("button", { name: "Entreprises", exact: true });
    await expect(tab).toBeEnabled();
    if (width === 1440) { await tab.focus(); await page.keyboard.press("Enter"); }
    else await tab.click();
    const wall = page.getByRole("region", { name: "Entreprises — accès Premium" });
    await expect(wall).toBeVisible();
    const subscribe = wall.getByRole("button", { name: "Débloquer avec Premium" });
    await expect(subscribe).toBeInViewport();
    expect(checkouts).toBe(0);
    expect(state.requests).toBe(0);
    await expect(page.locator(".ce-view")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (info.project.name === "chromium" && width !== 320) await page.screenshot({ path: `.context/premium-paywall-${width === 1440 ? "desktop" : "mobile"}.png`, fullPage: true });
    await wall.getByRole("button", { name: "Revenir à la vue d’ensemble" }).click();
    await expect(wall).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Répartition du portefeuille" })).toBeVisible();
    expect(checkouts).toBe(0);
    await tab.click();
    await subscribe.click();
    await expect(page.getByRole("button", { name: "Ouverture du paiement…" })).toBeDisabled();
    await expect.poll(() => checkouts).toBe(1);
    release();
    await expect(page).toHaveURL("https://checkout.stripe.com/c/premium-fixture");
    expect(checkouts).toBe(1);
    expect(errors).toEqual([]);
  });
}

test("Premium subscribers open their analyses without a paywall", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await exposureFixture(page);
  await page.goto("/dashboard");
  await navigateDashboard(page, "Répartition");
  await expect(page.getByRole("button", { name: "Entreprises", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Entreprises", exact: true }).click();
  await expect(page.locator(".ce-company")).toHaveCount(2);
  await expect(page.locator(".allocation-paywall")).toHaveCount(0);
});

test("paywall errors allow an explicit retry and never trigger payment on their own", async ({ page }) => {
  await exposureFixture(page, { paid: false });
  let failed = true;
  let checkouts = 0;
  await page.goto("/dashboard");
  await navigateDashboard(page, "Répartition");
  await page.route("**/api/stripe/subscription", route => route.fulfill({ status: failed ? 503 : 200, json: failed ? { error: "Indisponible" } : { tier: "free", status: "none" } }));
  await page.route("**/api/stripe/create-checkout", route => { checkouts++; return route.fulfill({ status: 503, json: { error: "Indisponible" } }); });
  await page.getByRole("button", { name: "Entreprises", exact: true }).click();
  const wall = page.getByRole("region", { name: "Entreprises — accès Premium" });
  await expect(wall.getByRole("alert")).toContainText("Impossible de vérifier votre abonnement");
  await expect(wall.getByRole("button", { name: "Débloquer avec Premium" })).toHaveCount(0);
  expect(checkouts).toBe(0);
  failed = false;
  await wall.getByRole("button", { name: "Réessayer", exact: true }).click();
  await wall.getByRole("button", { name: "Débloquer avec Premium" }).click();
  await expect(wall.getByRole("alert")).toContainText("Le paiement est indisponible");
  expect(checkouts).toBe(1);
  await wall.getByRole("button", { name: "Revenir à la vue d’ensemble" }).click();
  expect(checkouts).toBe(1);
});
