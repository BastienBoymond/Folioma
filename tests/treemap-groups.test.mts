import test from "node:test";
import assert from "node:assert/strict";
import {
  buildTreemapGroups, buildTreemapTiles, layoutTreemapTiles, treemapTileLabels,
  treemapGroupDescription, treemapGroupNotice, parseTreemapGrouping, enrichStock,
  convertCurrency, formatCurrency, localDay,
} from "@folioma/core";
import type { CurrencyState, EnrichedStock, StockQuote, UserStock } from "@folioma/shared-types";

const rates = { EUR: 1, USD: 2, GBP: 0.8 };
const day = localDay().dayStartAt;
const currency = (displayCurrency = "EUR"): CurrencyState => ({
  displayCurrency, convert: (value, from) => convertCurrency(value, from, displayCurrency, rates),
  fmt: (value, from) => formatCurrency(convertCurrency(value, from, displayCurrency, rates), displayCurrency), fmtChange: () => "",
});
function position(id: string, current = 100, options: Partial<EnrichedStock> = {}): EnrichedStock {
  const stock: UserStock = { id, code: id, shares: 1, costBasis: 50, costBasisCurrency: "EUR" };
  const quote: StockQuote = {
    name: id, symbol: id, currency: "EUR", status: "fresh", fetchedAt: new Date().toISOString(),
    today: { current, open: current, high: current, low: current, volume: 1 },
    previousClose: current, change: { value: 0, percent: 0 }, ticks: [],
    info: { isin: "US0000000001", type: "stock", exchange: "", eligibility: [], provider: "", issuer: "", symbol: id, sector: "", index: "" },
    daily: { dayStartAt: day, referenceAt: day, referencePrice: current, status: "available", value: 0, percent: 0 },
  };
  return { ...enrichStock(stock, quote, "Technologie", rates), ...options };
}
const close = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);

test("category tiles separate stock countries from funds, crypto and commodities", () => {
  const stocks = [position("us"), position("fr", 100, { country: "France" }), position("jp", 100, { country: "Japon" }),
    position("fund", 100, { assetCategory: "fund", country: "Fonds / ETF", sector: "ETF" }),
    position("crypto", 100, { assetType: "crypto", assetCategory: "crypto", sector: "Layer 1" }),
    position("gold", 100, { assetCategory: "commodity", sector: "Or" }),
    position("no-country", 100, { country: undefined }), position("unknown", 100, { assetCategory: "unknown", sector: undefined })];
  const groups = buildTreemapGroups(stocks, stocks, "category", "daily", currency());
  assert.deepEqual(groups.map(g => g.label).sort(), ["Actions US", "Actions France", "Actions Japon", "Fonds / ETF", "Crypto", "Matières premières", "Actions — pays non renseigné", "Non classé"].sort());
  assert.ok(groups.every(group => group.positionIds.length === 1));
  close(groups.reduce((sum, group) => sum + group.weight, 0), 1);
});

test("sector tiles retain ETF and crypto groups, gold and mining-equity distinctions", () => {
  const stocks = [position("gold", 100, { assetCategory: "commodity", sector: "Or" }),
    position("miner", 200, { sector: "Matériaux de base", name: "Gold Mining" }),
    position("etf", 100, { assetCategory: "fund", sector: "ETF" }),
    position("btc", 100, { assetType: "crypto", assetCategory: "crypto", sector: "Layer 1" }),
    position("industry", 100, { sector: "Industrie" }), position("unknown", 100, { sector: " " })];
  const groups = buildTreemapGroups(stocks, stocks, "sector", "daily", currency());
  assert.deepEqual(groups.map(g => g.label).sort(), ["Or", "Matériaux de base", "ETF", "Layer 1", "Industrie", "Non renseigné"].sort());
  assert.deepEqual(groups.find(g => g.label === "Or")?.positionIds, ["gold"]);
});

test("mixed-currency values and layout weights use market value independent of cost or performance", () => {
  const stocks = [position("eur", 100), position("usd", 200, { currency: "USD", totalValueEur: 100, country: "France", totalCost: NaN, gainLossPercent: NaN, daily: undefined })];
  for (const unit of ["EUR", "USD", "GBP"]) {
    const groups = buildTreemapGroups(stocks, stocks, "category", "gainloss", currency(unit));
    assert.equal(groups.length, 2);
    for (const group of groups) { close(group.weight, 0.5); close(group.value, 100 * rates[unit as keyof typeof rates]); }
    const rects = layoutTreemapTiles(buildTreemapTiles(stocks, groups, "category", null), 800, 400);
    for (const rect of rects) close(rect.w * rect.h, 160000);
  }
});

test("daily and P&L group returns aggregate reference and purchase values", () => {
  const stocks = [position("a", 120, { daily: { dayStartAt: day, referenceAt: day, referencePrice: 100, status: "available", value: 20, percent: 20 } }),
    position("b", 880, { totalCost: 550, totalCostEur: 550, daily: { dayStartAt: day, referenceAt: day, referencePrice: 800, status: "available", value: 80, percent: 10 } })];
  const [daily] = buildTreemapGroups(stocks, stocks, "category", "daily", currency());
  close(daily.performance.changePct, 100 / 900 * 100);
  close(daily.performance.changeValue, 100);
  const [pl] = buildTreemapGroups(stocks, stocks, "category", "gainloss", currency());
  close(pl.performance.changePct, 400 / 600 * 100);
  close(pl.value, 1000);
});

test("partial daily coverage remains explicit and stale references never become zero returns", () => {
  const stocks = [position("valid", 100), position("stale", 100, { quoteStatus: "stale" })];
  const [group] = buildTreemapGroups(stocks, stocks, "category", "daily", currency());
  close(group.valueEur, 200);
  assert.deepEqual(group.performance.dailyCoverage, { available: 1, total: 2 });
  assert.match(treemapGroupDescription(group, "daily"), /Partiel · 1\/2/);
  const [unavailable] = buildTreemapGroups(stocks, stocks.map(s => ({ ...s, quoteStatus: "stale" })), "category", "daily", currency());
  assert.ok(Number.isNaN(unavailable.performance.changePct));
  assert.match(treemapGroupNotice(unavailable, "daily")!, /Jour indisponible/);
});

test("known group membership retains a missing quote in count and coverage", () => {
  const btc = position("btc", 100, { assetType: "crypto", assetCategory: "crypto" });
  const missing: UserStock = { id: "eth", code: "ETH", shares: 1, costBasis: 10, assetType: "crypto" };
  const [group] = buildTreemapGroups([btc, missing], [btc], "category", "daily", currency());
  assert.deepEqual(new Set(group.positionIds), new Set(["btc", "eth"]));
  assert.equal(group.partialValue, true);
  assert.deepEqual(group.performance.dailyCoverage, { available: 1, total: 2 });
  close(group.value, 100);
});

test("unavailable display conversion keeps EUR area but reports value as unavailable", () => {
  const stock = position("a");
  const [group] = buildTreemapGroups([stock], [stock], "category", "daily", { ...currency(), convert: () => NaN });
  close(group.valueEur, 100);
  assert.ok(Number.isNaN(group.value));
  assert.equal(group.partialValue, true);
});

test("drill-down selects only member positions; missing selections fall back to group overview", () => {
  const stocks = [position("us1"), position("us2"), position("fr", 100, { country: "France" })];
  const groups = buildTreemapGroups(stocks, stocks, "category", "daily", currency());
  const overview = buildTreemapTiles(stocks, groups, "category", null);
  assert.equal(overview.length, 2);
  assert.ok(overview.every(tile => tile.kind === "group"));
  const children = buildTreemapTiles(stocks, groups, "category", "category:Actions US");
  assert.deepEqual(children.map(tile => tile.kind === "position" && tile.stock.id), ["us1", "us2"]);
  assert.deepEqual(buildTreemapTiles(stocks, groups, "category", "gone"), overview);
  close(groups[0].weight, 2 / 3);
  assert.equal(buildTreemapTiles(stocks, [], "positions", null).length, 3);
});

test("zero, unvalued and empty inputs do not manufacture group areas or percentages", () => {
  for (const stocks of [[], [position("zero", 0)], [position("missing", 100, { totalValueEur: NaN, totalValue: NaN })]]) {
    assert.deepEqual(buildTreemapGroups(stocks, stocks, "category", "daily", currency()), []);
  }
  assert.deepEqual(layoutTreemapTiles([], 500, 500), []);
  assert.equal(parseTreemapGrouping("sector"), "sector");
  for (const saved of [undefined, null, "invalid", {}, "positions"]) assert.equal(parseTreemapGrouping(saved), "positions");
});

test("group labels and accessible descriptions contain value, weight, count and performance", () => {
  const stocks = [position("us1"), position("us2")];
  const groups = buildTreemapGroups(stocks, stocks, "category", "daily", currency());
  const [rect] = layoutTreemapTiles(buildTreemapTiles(stocks, groups, "category", null), 500, 500);
  const labels = treemapTileLabels(rect, "daily", currency().fmt).map(label => label.text).join(" ");
  for (const fragment of ["Actions US", "2 positions", "100,0 %", "JOUR", "0.00%", "200,00"]) assert.ok(labels.includes(fragment), labels);
  assert.ok(!labels.includes("Cours"));
  assert.match(treemapGroupDescription(groups[0], "daily"), /2 positions/);
  const [compact] = layoutTreemapTiles(buildTreemapTiles(stocks, groups, "category", null), 400, 100);
  const compactLabels = treemapTileLabels(compact, "daily", currency().fmt).map(label => label.text).join(" ");
  for (const fragment of ["Actions US", "2 positions", "100,0 %", "Jour 0.00%", "200,00"]) assert.ok(compactLabels.includes(fragment), compactLabels);
});
