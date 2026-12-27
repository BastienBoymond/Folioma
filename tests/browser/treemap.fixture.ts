import type { Page } from "@playwright/test";
import type { StockQuote, UserStock, EnrichedStock } from "@folioma/shared-types";
const localDay = () => { const start = new Date(); start.setHours(0, 0, 0, 0); return { dayStartAt: start.toISOString() }; };

export const treemapAuth = { tokens: { accessToken: "treemap-fixture", refreshToken: "fixture", expiresAt: Date.now() + 3600000 }, user: { id: 1, email: "fixture@example.test", tier: "paid" } };
const instruments = [
  { code: "NVDA", name: "NVIDIA", isin: "US67066G1040", sector: "Technologie", value: 120, type: "stock" },
  { code: "MSFT", name: "MICROSOFT", isin: "US5949181045", sector: "Technologie", value: 880, type: "stock" },
  { code: "AIR", name: "AIR LIQUIDE", isin: "FR0000120073", sector: "Industrie", value: 400, type: "stock" },
  { code: "WORLD", name: "MSCI World ETF", isin: "IE0000000001", sector: "", value: 900, type: "etf" },
  { code: "GOLD", name: "iShares Physical Gold", isin: "IE00B4ND3602", sector: "", value: 250, type: "stock" },
  { code: "BTC", name: "BTC", isin: "", sector: "Layer 1", value: 650, type: "crypto" },
];
export const treemapHoldings: UserStock[] = instruments.map(instrument => ({ id: instrument.code, code: instrument.code, shares: 1, costBasis: instrument.value * 0.8, assetType: instrument.type === "crypto" ? "crypto" : "stock" }));

export async function treemapFixture(page: Page, authenticate = true) {
  const state = { active: "1", multiplier: 1, stale: false, portfolioName: "Mon portefeuille", nameSuffix: "", holdings: structuredClone(treemapHoldings), missingCrypto: false, rates: { EUR: 1, USD: 1.15, GBP: 0.8 } as Record<string, number>, rateStatus: "fresh" as "fresh" | "stale" };
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  if (authenticate) await page.addInitScript(auth => localStorage.setItem("folioma_auth", JSON.stringify(auth)), treemapAuth);
  const current = () => state.active === "1" ? state.holdings : state.holdings.filter(s => s.assetType === "crypto");
  const quote = (code: string, dayStartAt = localDay().dayStartAt): StockQuote | null => {
    const instrument = instruments.find(i => i.code === code);
    if (!instrument || (state.missingCrypto && code === "BTC")) return null;
    const value = instrument.value * state.multiplier;
    return {
      name: instrument.name + state.nameSuffix, symbol: code, currency: "EUR", status: state.stale ? "stale" : "fresh", fetchedAt: new Date().toISOString(),
      today: { current: value, open: value, high: value, low: value, volume: 100 }, previousClose: value * 0.9,
      change: { value: value * 0.1, percent: 100 / 9 }, ticks: [],
      daily: { dayStartAt, referenceAt: dayStartAt, referencePrice: value * 0.9, status: "available", value: value * 0.1, percent: 100 / 9 },
      info: { isin: instrument.isin, symbol: code, exchange: "", eligibility: [], provider: "", issuer: "", sector: instrument.sector, index: "", type: instrument.type },
    };
  };
  await page.route("**/api/**", async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname.replace(/^\/api/, "").replace(/\/$/, "");
    const send = (body: unknown) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    const portfolios = [{ id: 1, name: state.portfolioName, isActive: state.active === "1" }, { id: 2, name: "Crypto", isActive: state.active === "2" }];
    if (path === "/stripe/subscription") return send({ tier: "paid", status: "active" });
    if (path === "/exchange-rates") return send({ base: "EUR", rates: state.rates, status: state.rateStatus, updatedAt: new Date().toISOString() });
    if (path === "/sectors") return send({ sectors: Object.fromEntries(instruments.map(i => [i.isin, i.sector])) });
    if (path === "/portfolios") return send(portfolios);
    if (/^\/portfolios\/\d+\/active$/.test(path)) { state.active = path.split("/")[2]; return send({ ok: true }); }
    if (/^\/portfolios\/\d+\/stocks$/.test(path)) return send(current());
    if (path === "/wealth") return send({ portfolios: portfolios.map(p => ({ id: String(p.id), name: p.name, stocks: state.holdings })), manualAssets: [] });
    if (path === "/quotes") {
      const body = request.postDataJSON() as { stocks: { code: string }[]; dayStartAt?: string };
      return send({ quotes: body.stocks.map(s => quote(s.code, body.dayStartAt)) });
    }
    if (path === "/share/fixture") return send({ portfolioName: "Portefeuille partagé", sharedAt: new Date().toISOString(), expiresAt: null,
      holdings: current(), stocks: current().flatMap((holding): EnrichedStock[] => {
        const q = quote(holding.code);
        if (!q) return [];
        const category = holding.code === "GOLD" ? "commodity" : holding.code === "WORLD" ? "fund" : holding.assetType === "crypto" ? "crypto" : "stock";
        return [{ ...holding, name: q.name, currency: "EUR", currentPrice: q.today.current, totalValue: q.today.current,
          totalValueEur: q.today.current, totalCost: holding.costBasis, totalCostEur: holding.costBasis,
          gainLossPercent: (q.today.current / holding.costBasis - 1) * 100, dailyChangeValue: q.change.value, dailyChangePercent: q.change.percent,
          quoteStatus: q.status, daily: q.daily, assetCategory: category,
          sector: category === "commodity" ? "Or" : category === "fund" ? "ETF" : q.info?.sector,
          country: q.info?.isin?.startsWith("US") ? "États-Unis" : "France" }];
      }) });
    if (path.startsWith("/history/")) return send({ dates: [], stocks: {}, portfolio: [], names: {} });
    if (path.startsWith("/dividends/dashboard/")) return send({ years: [2026], currentYear: 2026, asOf: new Date().toISOString().slice(0, 10), entries: [], coverage: [] });
    if (path.startsWith("/dividends/")) return send({ history: [], lastAmount: null, annualYield: null });
    if (path.includes("articles")) return send({ articles: [], summary: null });
    return send({ ok: true });
  });
  return { state, errors };
}
