import test from "node:test";
import assert from "node:assert/strict";
import {
  enrichStock, collectSectorIsins, buildAllocationSummary, selectAllocationDetails,
  convertCurrency, formatCurrency, formatAllocationPercent, allocationColor,
} from "@folioma/core";
import { parseQuotePage } from "@folioma/market-data";
import type { CurrencyState, EnrichedStock, StockQuote, UserStock } from "@folioma/shared-types";

const rates = { EUR: 1, USD: 1.15, GBP: 0.85 };
function currency(displayCurrency = "EUR", fx: Record<string, number> = rates): CurrencyState {
  const convert = (value: number, from: string) => convertCurrency(value, from, displayCurrency, fx);
  return { displayCurrency, status: "fresh", rates: fx, convert,
    fmt: (value, from) => formatCurrency(convert(value, from), displayCurrency), fmtChange: () => "" };
}
const holding: UserStock = { id: "gold", code: "IE00B4ND3602", shares: 1, costBasis: 80, costBasisCurrency: "USD", assetType: "stock" };
const quote: StockQuote = {
  name: "GOLD/ISHARES PHY", symbol: "1uIGLN.L", currency: "USD", today: { current: 84.52, open: 84, high: 85, low: 83, volume: 100 },
  previousClose: 84.34, change: { value: 0.18, percent: 0.213 }, ticks: [], status: "fresh", fetchedAt: "2026-09-17T12:00:00Z",
};
function info(isin: string, type = "stock"): StockQuote["info"] {
  return { isin, type, symbol: "TEST", exchange: "LSE", eligibility: [], provider: "", issuer: "", sector: "", index: "" };
}
function position(id: string, value: number, options: Partial<EnrichedStock> = {}): EnrichedStock {
  return { ...enrichStock({ ...holding, id, code: `US${id}`, costBasis: 0 }, { ...quote, name: id, currency: "EUR", info: info("US0000000001"), today: { ...quote.today, current: value } }, "Technologie", rates), ...options };
}
const close = (actual: number | null, expected: number) => assert.ok(actual !== null && Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);

test("real gold metadata wins over the provider stock type without changing routing or valuation", () => {
  const page = '<title>GOLD/ISHARES PHY Cours Action IGLN</title><span class="c-faceplate__price-currency"> USD</span>{"fv_code_isin":"IE00B4ND3602_IGLN","fv_bourse_label":"LSE","page_cat3":"stock"}';
  const gold = enrichStock(holding, { ...quote, ...parseQuotePage(page, "1uIGLN.L") }, undefined, rates);
  assert.equal(gold.assetCategory, "commodity");
  assert.equal(gold.assetType, "stock");
  assert.equal(gold.sector, "Or");
  assert.equal(gold.country, "Matières premières");
  assert.equal(gold.currency, "USD");
  assert.equal(gold.currentPrice, 84.52);
  close(gold.totalValueEur, 84.52 / 1.15);
});

test("gold classification supports quote ISIN and holding ISIN fallback", () => {
  for (const [stock, q] of [
    [{ ...holding, code: "1uIGLN.L" }, { ...quote, info: info("ie00b4nd3602") }],
    [holding, quote],
  ] as const) assert.equal(enrichStock(stock, q, undefined, rates).assetCategory, "commodity");
});

test("gold names do not misclassify mining equities or unrecognised instruments", () => {
  for (const name of ["Barrick Gold", "Goldman Sachs", "GOLD/ISHARES PHY"]) {
    const stock = enrichStock({ ...holding, code: "US1234567890" }, { ...quote, name, info: info("US1234567890") }, "Matériaux de base", rates);
    assert.equal(stock.assetCategory, "stock");
    assert.equal(stock.sector, "Matériaux de base");
    assert.equal(stock.country, "États-Unis");
  }
  assert.equal(enrichStock({ ...holding, code: "UNKNOWN" }, quote).assetCategory, "unknown");
});

test("fund and crypto classification preserves their sector and separate geography", () => {
  for (const type of ["etf", "fund"]) {
    const fund = enrichStock({ ...holding, code: "IE1234567890" }, { ...quote, info: info("IE1234567890", type) }, "Technologie", rates);
    assert.equal(fund.assetCategory, "fund");
    assert.equal(fund.sector, "ETF");
    assert.equal(fund.country, "Fonds / ETF");
  }
  const crypto = enrichStock({ ...holding, assetType: "crypto", code: "BTC" }, { ...quote, info: { ...info("", "crypto"), sector: "Layer 1" } }, undefined, rates);
  assert.equal(crypto.assetCategory, "crypto");
  assert.equal(crypto.sector, "Layer 1");
  assert.equal(crypto.country, "Crypto");
});

test("sector requests exclude recognised gold, funds and null quotes but retain miners", () => {
  assert.deepEqual(collectSectorIsins([
    { ...quote, info: info(holding.code) }, { ...quote, info: info("IE1234567890", "fund") },
    { ...quote, info: info("CA0679011084") }, { ...quote, info: info("ca0679011084") }, null,
  ]), ["CA0679011084"]);
});

test("unknown classification and blank sector/country remain explicit", () => {
  const stock = position("unknown", 100, { assetCategory: "unknown", sector: " ", country: "" });
  const summary = buildAllocationSummary([stock], [stock], currency());
  assert.equal(summary.groups.category[0].label, "Non classé");
  assert.equal(summary.groups.sector[0].label, "Non renseigné");
  assert.equal(summary.groups.country[0].label, "Non renseigné");
});

test("all breakdowns use converted market value and sum to one", () => {
  const stocks = [position("EUR", 100), position("USD", 115, { currency: "USD" }), position("GBP", 85, { currency: "GBP" })];
  for (const displayCurrency of ["EUR", "USD", "GBP"]) {
    const summary = buildAllocationSummary(stocks, stocks, currency(displayCurrency));
    for (const stock of summary.positions) close(stock.weight, 1 / 3);
    for (const groups of Object.values(summary.groups)) close(groups.reduce((sum, group) => sum + group.weight, 0), 1);
    assert.deepEqual(summary.groups.currency.map(group => group.label).sort(), ["EUR", "GBP", "USD"]);
    close(summary.totalValue, 300 * rates[displayCurrency as keyof typeof rates]);
  }
});

test("gold is 0.2 percent of the portfolio and 100 percent of its group", () => {
  const gold = position("gold", 2, { code: holding.code, assetCategory: "commodity", sector: "Or", country: "Matières premières" });
  const equity = position("equity", 998);
  const summary = buildAllocationSummary([gold, equity], [gold, equity], currency());
  const before = structuredClone(summary);
  const details = selectAllocationDetails(summary, "sector:Or");
  assert.equal(details.positions.length, 1);
  close(details.positions[0].weight, 0.002);
  close(details.positions[0].groupWeight, 1);
  assert.equal(formatAllocationPercent(details.positions[0].weight), "0,2 %");
  assert.deepEqual(summary, before, "selection must not change overview or concentration");
  assert.equal(selectAllocationDetails(summary, null).positions.length, 2);
  assert.equal(selectAllocationDetails(summary, "sector:missing").group, null);
  assert.equal(selectAllocationDetails(summary, "sector:missing").positions.length, 2);
});

test("each dimension selects only its own group and category colours are stable", () => {
  const stocks = [position("a", 100), position("b", 200, { country: "France", sector: "Santé" })];
  const first = buildAllocationSummary(stocks, stocks, currency());
  const second = buildAllocationSummary(stocks, [...stocks].reverse(), currency());
  for (const groups of Object.values(first.groups)) for (const group of groups) {
    const details = selectAllocationDetails(first, group.id);
    assert.deepEqual(details.positions.map(p => p.stock.id).sort(), [...group.positionIds].sort());
    close(details.positions.reduce((sum, p) => sum + (p.groupWeight ?? 0), 0), 1);
    assert.equal(second.groups[group.dimension].find(g => g.id === group.id)?.color, group.color);
  }
  assert.equal(allocationColor("Or"), allocationColor("Matières premières"));
  assert.equal(allocationColor("ETF"), allocationColor("Fonds / ETF"));
});

test("top five are ranked by value and correctly exclude the sixth position", () => {
  const stocks = [10, 60, 20, 30, 40, 50].map(value => position(String(value), value));
  const summary = buildAllocationSummary(stocks, stocks, currency());
  assert.deepEqual(summary.topPositions.map(p => p.value), [60, 50, 40, 30, 20]);
  close(summary.topFiveWeight, 200 / 210);
});

test("missing quotes and FX stay visible with partial totals and null weights", () => {
  const known = position("known", 100);
  const noFx = position("no-fx", 200, { currency: "XYZ" });
  const missing = { ...holding, id: "missing" };
  const summary = buildAllocationSummary([known, noFx, missing], [known, noFx], currency());
  assert.equal(summary.partial, true);
  assert.equal(summary.positions.length, 3);
  assert.equal(summary.valuedCount, 1);
  assert.equal(summary.totalValue, 100);
  assert.equal(summary.positions[0].weight, 1);
  for (const position of summary.positions.slice(1)) { assert.equal(position.value, null); assert.equal(position.weight, null); }
  assert.match(summary.notices.join(" "), /2 positions.*valeur connue/);
  assert.equal(selectAllocationDetails(summary, null).positions.length, 3);
  const selected = selectAllocationDetails(summary, "category:Actions");
  assert.equal(selected.positions.length, 2, "known group membership survives an unavailable conversion");
  assert.equal(selected.positions.find(position => position.stock.id === "no-fx")?.groupWeight, null);
});

test("unavailable, zero and empty portfolios never manufacture chart percentages", () => {
  const unavailable = buildAllocationSummary([holding], [], currency());
  assert.equal(unavailable.totalValue, null);
  assert.equal(unavailable.partial, true);
  const zero = position("zero", 0);
  const allZero = buildAllocationSummary([zero], [zero], currency());
  assert.equal(allZero.totalValue, 0);
  assert.equal(allZero.positions[0].weight, null);
  assert.equal(allZero.partial, false);
  for (const summary of [unavailable, allZero, buildAllocationSummary([], [], currency())]) {
    assert.equal(summary.topFiveWeight, null);
    assert.ok(Object.values(summary.groups).every(groups => groups.length === 0));
  }
});

test("stale quotes contribute known values and retain their timestamp", () => {
  const stale = position("stale", 115, { currency: "USD", quoteStatus: "stale", quoteFetchedAt: "2026-09-16T12:00:00Z" });
  const summary = buildAllocationSummary([stale], [stale], { ...currency(), status: "stale", updatedAt: "2026-09-16T12:00:00Z" });
  close(summary.totalValue, 100);
  assert.equal(summary.positions[0].quoteFetchedAt, stale.quoteFetchedAt);
  assert.match(summary.notices.join(" "), /dernier cours connu/);
  assert.match(summary.notices.join(" "), /Taux de change anciens/);
});

test("asset filtering applies equally to raw holdings, coverage, groups and concentration", () => {
  const equity = position("equity", 100);
  const crypto = position("crypto", 100, { assetType: "crypto", assetCategory: "crypto" });
  const missingCrypto = { ...holding, id: "missing", assetType: "crypto" as const };
  const stockSummary = buildAllocationSummary([equity, crypto, missingCrypto], [equity, crypto], currency(), "stock");
  assert.equal(stockSummary.partial, false);
  assert.equal(stockSummary.positions.length, 1);
  assert.equal(stockSummary.totalValue, 100);
  const cryptoSummary = buildAllocationSummary([equity, crypto, missingCrypto], [equity, crypto], currency(), "crypto");
  assert.equal(cryptoSummary.partial, true);
  assert.equal(cryptoSummary.positions.length, 2);
  assert.equal(cryptoSummary.groups.category[0].label, "Crypto");
});

test("allocation does not depend on missing purchase FX; invalid values never draw arcs", () => {
  const missingCost = position("cost", 100, { costBasisCurrency: "XYZ", totalCostEur: NaN });
  assert.equal(buildAllocationSummary([missingCost], [missingCost], currency()).partial, false);
  for (const value of [-1, NaN, Infinity]) {
    const invalid = position("invalid", 1, { totalValue: value });
    const summary = buildAllocationSummary([invalid], [invalid], currency());
    assert.equal(summary.totalValue, null);
    assert.equal(summary.groups.category.length, 0);
  }
  assert.equal(formatAllocationPercent(0.00002), "< 0,1 %");
  assert.equal(formatAllocationPercent(null), "—");
});
