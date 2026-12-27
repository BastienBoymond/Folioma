import type { Page } from "@playwright/test";
import { estimatedExposureCompositions, exposureCompositions, exposureHoldings, exposureQuote } from "../fixtures/exposure-data.mts";

const exposureAuth = (paid = true) => ({ tokens: { accessToken: "exposure-fixture", refreshToken: "fixture", expiresAt: Date.now() + 3600000 }, user: { id: 1, email: "exposure@example.test", tier: paid ? "paid" : "free" } });

export async function exposureFixture(page: Page, options: { paid?: boolean; estimates?: boolean } = {}) {
  const state = { active: "1", paid: options.paid ?? true, requests: 0, requestedEstimates: false, estimates: options.estimates ?? false, pending: null as Promise<void> | null, failure: false };
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(auth => localStorage.setItem("folioma_auth", JSON.stringify(auth)), exposureAuth(state.paid));
  await page.route("**/api/**", async route => {
    const request = route.request(), path = new URL(request.url()).pathname.replace(/^\/api/, "").replace(/\/$/, "");
    const send = (body: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    const portfolios = [{ id: 1, name: "Mon portefeuille", isActive: state.active === "1" }, { id: 2, name: "Actions directes", isActive: state.active === "2" }];
    if (path === "/stripe/subscription") return send({ tier: state.paid ? "paid" : "free", status: state.paid ? "active" : "none" });
    if (path === "/exchange-rates") return send({ base: "EUR", rates: { EUR: 1, USD: 2, GBP: .8 }, status: "fresh", updatedAt: new Date().toISOString() });
    if (path === "/sectors") return send({ sectors: {} });
    if (path === "/integrations") return send({ premium: state.paid, mcpUrl: "https://api.folioma.test/mcp", apiUrl: "https://api.folioma.test/api/v1", credentials: [], activity: [] });
    if (path === "/portfolios") return send(portfolios);
    if (/^\/portfolios\/\d+\/active$/.test(path)) { state.active = path.split("/")[2]; return send({ ok: true }); }
    if (/^\/portfolios\/\d+\/stocks$/.test(path)) return send(state.active === "1" ? exposureHoldings : [exposureHoldings[2]]);
    if (path === "/wealth") return send({ portfolios: portfolios.map(p => ({ id: String(p.id), name: p.name, stocks: p.id === 1 ? exposureHoldings : [exposureHoldings[2]] })), manualAssets: [] });
    if (path === "/quotes") {
      const body = request.postDataJSON() as { stocks: { code: string }[] };
      return send({ quotes: body.stocks.map(s => exposureQuote(exposureHoldings.find(stock => stock.code === s.code)!)) });
    }
    if (path === "/etf-compositions") {
      state.requests++;
      state.requestedEstimates = request.postDataJSON().includeEstimates === true;
      await state.pending;
      if (!state.paid) return send({ error: "Cette analyse est réservée aux comptes Premium." }, 403);
      if (state.failure) return send({ error: "Analyse indisponible. Réessayez." }, 503);
      return send({ compositions: state.estimates && state.requestedEstimates ? estimatedExposureCompositions : exposureCompositions });
    }
    if (path.startsWith("/history/")) return send({ dates: [], stocks: {}, portfolio: [], names: {} });
    if (path.startsWith("/dividends/dashboard/")) return send({ years: [2026], currentYear: 2026, asOf: "2026-09-18", entries: [], coverage: [] });
    if (path.startsWith("/dividends/")) return send({ history: [], lastAmount: null, annualYield: null });
    if (path.includes("articles")) return send({ articles: [], summary: null });
    return send({ ok: true });
  });
  return { state, errors };
}

export async function checkCompanyControls(page: Page) {
  const { expect } = await import("@playwright/test");
  await page.getByRole("button", { name: "Entreprises", exact: true }).click();
  const companies = page.locator(".ce-company");
  await expect(companies).toHaveCount(2);
  await expect(companies.first().locator("summary")).toContainText("190,00");
  await expect(companies.first().locator("summary")).toContainText("11,88 %");
  await companies.first().locator("summary").click();
  await expect(companies.first().locator(".ce-contributions li")).toHaveCount(3);
  await expect(companies.first()).toContainText("5,00 % de cet ETF");
  await expect(companies.first()).toContainText("8,00 % de cet ETF");
  await expect(companies.first().getByRole("link")).toHaveCount(2);
  await expect(companies.first()).toContainText("2026-06-30");
  await page.getByLabel("Rechercher une entreprise").fill("meta");
  await expect(companies).toHaveCount(1);
  await expect(companies.first()).toContainText("Meta Platforms");
  await page.getByLabel("Présentes dans plusieurs investissements", { exact: true }).check();
  await expect(companies).toHaveCount(0);
  await expect(page.getByText("Aucune entreprise ne correspond à ces critères.")).toBeVisible();
  await page.getByLabel("Rechercher une entreprise").fill("");
  await expect(companies).toHaveCount(1);
  await expect(companies.first()).toContainText("Apple");
  await expect(page.locator(".ce-sources")).toContainText("Données anciennes");
  await expect(page.locator(".ce-legend-missingValue")).toContainText("86,88 %");
}

export async function checkEstimatedCompanyControls(page: Page) {
  const { expect } = await import("@playwright/test");
  await page.getByRole("button", { name: "Entreprises", exact: true }).click();
  const companies = page.locator(".ce-company");
  await expect(companies).toHaveCount(20);
  await expect(page.getByRole("heading", { name: "25 entreprises identifiées" })).toBeVisible();
  await expect(page.locator(".ce-legend-estimatedValue")).toContainText("93,56 %");
  await expect(page.locator(".ce-legend-missingValue")).toContainText("0,00 %");
  await expect(page.locator(".ce-legend-otherValue")).toContainText("0,19 %");
  const first = companies.first();
  await expect(first.locator("summary")).toContainText("Apple");
  await expect(first.locator("summary")).toContainText("200,00");
  await expect(first.locator("summary")).toContainText("12,50 %");
  await expect(first.locator("summary")).toContainText("Inclut une estimation");
  await first.locator("summary").focus();
  await page.keyboard.press("Enter");
  await expect(first).toHaveAttribute("open", "");
  await expect(first.locator(".ce-contributions")).toContainText("1 000,00");
  await expect(first.locator(".ce-contributions")).toContainText("6,00 % = 60,00");
  await expect(first.locator(".ce-contributions")).toContainText("ETF Monde");
  await expect(first.locator(".ce-contributions")).toContainText("iShares Core MSCI World");
  await expect(first.getByRole("link", { name: "ISIN et pondérations détaillées" })).toHaveCount(2);
  await page.getByRole("button", { name: "Afficher plus", exact: true }).click();
  await expect(companies).toHaveCount(25);
  await page.getByLabel("Rechercher une entreprise").fill("meta");
  await expect(companies).toHaveCount(1);
  await expect(companies.first().locator("summary")).toContainText("2,81 %");
  await page.getByLabel("Rechercher une entreprise").fill("");
  await expect(companies).toHaveCount(20);
  await page.getByRole("link", { name: "Voir les ETF et leurs sources ↓" }).click();
  await expect(page.getByRole("heading", { name: "Couverture des ETF", exact: true })).toBeInViewport();
  const fund = page.locator(".ce-sources li").filter({ hasText: "ETF Monde" });
  await fund.locator("summary").click();
  await expect(fund.locator(".ce-source-detail")).toContainText("IE00B4L5Y983");
  await expect(fund.locator(".ce-source-detail")).toContainText("2026-09-17");
  await expect(fund.getByRole("link", { name: "ISIN et pondérations détaillées" })).toHaveAttribute("href", /asOfDate=20260917$/);
  await page.locator(".ce-method summary").click();
  await expect(page.locator(".ce-method")).toContainText("ne décrivent pas la composition exacte");
  expect(await page.locator(".ce-view").evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
}
