import { navigateDashboard } from "./navigation";
import { expect, type Page } from "@playwright/test";
import type { HoldingInput, InstrumentSearchResult, StockQuote, UserStock } from "@folioma/shared-types";

export const result: InstrumentSearchResult = { code: "1rPTTE", name: "TOTALENERGIES", symbol: "TTE", exchange: "Euronext Paris", assetType: "stock" };
export const original: UserStock[] = [
  { id: "tte", code: "1rPTTE", shares: 25, costBasis: 52.4312345, costBasisCurrency: "USD", assetType: "stock" },
  { id: "missing", code: "UNAVAILABLE", shares: 3, costBasis: 22.5, costBasisCurrency: "EUR", assetType: "stock" },
  { id: "btc", code: "BTC", shares: 0.025, costBasis: 61000, costBasisCurrency: "EUR", assetType: "crypto" },
  { id: "world", code: "1rTWLD", shares: 100, costBasis: 375.5, costBasisCurrency: "EUR", assetType: "stock" },
];

export async function portfolioFixture(page: Page, initial = original, options: { authenticate?: boolean; navigate?: boolean } = {}) {
  const state = {
    active: "1", portfolios: [{ id: 1, name: "Mon portefeuille" }, { id: 2, name: "Long terme" }],
    stocks: { "1": structuredClone(initial), "2": [{ id: "second", code: "SOL", shares: 2, costBasis: 100, assetType: "crypto" as const }] } as Record<string, UserStock[]>,
    rates: { EUR: 1, USD: 1.15, GBP: 0.85 } as Record<string, number>,
    prices: {} as Record<string, number>,
    writes: [] as { path: string; method: string; body: HoldingInput | null }[],
    failWrite: false, failRemove: false, failRead: false, writeDelay: undefined as Promise<void> | undefined,
    search: async (_query: string, _type: string): Promise<InstrumentSearchResult[]> => [result, { ...result, code: "TTE", exchange: "NYSE" }],
  };
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  if (options.authenticate !== false) await page.addInitScript(() => localStorage.setItem("folioma_auth", JSON.stringify({ tokens: { accessToken: "browser-fixture", refreshToken: "fixture", expiresAt: Date.now() + 3600000 }, user: { id: 1, email: "fixture@example.test", tier: "paid" } })));
  await page.route("**/api/**", async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname.replace(/^\/api/, ""), method = request.method();
    const send = (body: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (path === "/stripe/subscription") return send({ tier: "paid", status: "active" });
    if (path === "/exchange-rates") return send({ base: "EUR", rates: state.rates, status: "fresh", updatedAt: new Date().toISOString(), expiresAt: Date.now() + 60_000 });
    if (path === "/sectors") return send({ sectors: { FR0000120271: "Énergie" } });
    if (path === "/wealth") return send({ portfolios: state.portfolios.map(p => ({ id: String(p.id), name: p.name, stocks: state.stocks[String(p.id)] })), manualAssets: [] });
    if (path.startsWith("/history/")) return send({ dates: [], stocks: {}, portfolio: [], names: {} });
    if (path.startsWith("/dividends/dashboard/")) return send({ years: [2026], currentYear: 2026, asOf: "2026-09-17", entries: [], coverage: [] });
    if (path === "/quotes/") {
      const { stocks } = request.postDataJSON() as { stocks: { code: string }[] };
      return send({ quotes: stocks.map(({ code }): StockQuote | null => code === "UNAVAILABLE" ? null : {
        name: code === "1rPTTE" ? "TOTALENERGIES" : code === "1rTWLD" ? "Amundi MSCI World Swap UCITS ETF" : code,
        symbol: code, currency: "EUR", status: "fresh", fetchedAt: new Date().toISOString(),
        today: { current: state.prices[code] ?? (code === "BTC" ? 64000 : 79.63), open: 79, high: 80, low: 78, volume: 100 }, previousClose: 79, change: { value: 0.63, percent: 0.8 }, ticks: [],
        info: { symbol: code, isin: code === "1rPTTE" ? "FR0000120271" : "", exchange: "Euronext Paris", eligibility: [], provider: "", issuer: "", sector: "", index: "", type: code === "1rTWLD" ? "ETF" : "stock" },
      }) });
    }
    if (path === "/instruments/search") {
      try { return await send({ results: await state.search(url.searchParams.get("query") ?? "", url.searchParams.get("assetType") ?? "") }); }
      catch { return send({ error: "Recherche indisponible" }, 503); }
    }
    if (path === "/portfolios/" && method === "GET") return send(state.portfolios.map(p => ({ ...p, isActive: String(p.id) === state.active })));
    const active = path.match(/^\/portfolios\/(\d+)\/active$/);
    if (active) { state.active = active[1]; return send({ ok: true }); }
    const match = path.match(/^\/portfolios\/(\d+)\/stocks(?:\/([^/]+))?$/);
    if (match) {
      const [, id, stockId] = match;
      if (method === "GET") return state.failRead ? send({ error: "offline" }, 503) : send(state.stocks[id]);
      const body = request.postData() ? request.postDataJSON() as HoldingInput : null;
      state.writes.push({ path, method, body });
      if (state.writeDelay) await state.writeDelay;
      if (state.failWrite || (method === "DELETE" && state.failRemove)) return send({ error: "Enregistrement indisponible" }, 503);
      if (method === "POST") state.stocks[id].push({ ...body!, id: `new-${state.writes.length}` });
      if (method === "PATCH") state.stocks[id] = state.stocks[id].map(stock => stock.id === stockId ? { ...stock, ...body } : stock);
      if (method === "DELETE") state.stocks[id] = state.stocks[id].filter(stock => stock.id !== stockId);
      return send({ ok: true });
    }
    const portfolio = path.match(/^\/portfolios\/(\d+)$/);
    if (portfolio && method === "PATCH") { const data = request.postDataJSON() as { name: string }; state.portfolios = state.portfolios.map(p => String(p.id) === portfolio[1] ? { ...p, name: data.name } : p); return send({ ok: true }); }
    if (portfolio && method === "DELETE") { state.portfolios = state.portfolios.filter(p => String(p.id) !== portfolio[1]); state.active = String(state.portfolios[0].id); return send({ ok: true }); }
    return send({ error: `Unexpected fixture request: ${path}` }, 404);
  });
  if (options.navigate !== false) {
    await page.goto("/dashboard");
    await navigateDashboard(page, "Portefeuille");
    await expect(page.getByRole("heading", { name: "Mon portefeuille", exact: true })).toBeVisible();
    await expect(page.getByText("Chargement des actifs…")).toHaveCount(0);
  }
  return { state, errors };
}
