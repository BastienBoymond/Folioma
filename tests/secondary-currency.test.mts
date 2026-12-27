import test from "node:test";
import assert from "node:assert/strict";
import {
  createCurrencyState, parseSecondaryCurrency, secondaryStockAmounts, treemapPositionDescription,
  enrichStock, localDay, treemapLabels, treemapTileLabels, treemapGroupDescription,
  buildTreemapGroups, buildTreemapTiles, layoutTreemapTiles, computePortfolioSummary,
} from "@folioma/core";
import type { EnrichedStock, StockQuote } from "@folioma/shared-types";

const rates = { EUR: 1, USD: 2, GBP: 0.8 };
const currency = (main = "EUR", secondary: string | null = "GBP", nextRates = rates) => createCurrencyState({ rates: nextRates, status: "fresh" }, main, secondary);
function stock(overrides: Partial<EnrichedStock> = {}): EnrichedStock {
  const start = localDay().dayStartAt;
  const quote: StockQuote = {
    name: "Position", symbol: "TEST", currency: "USD", status: "fresh", fetchedAt: new Date().toISOString(),
    today: { current: 120, open: 100, high: 120, low: 100, volume: 100 },
    previousClose: 100, change: { value: 20, percent: 20 }, ticks: [],
    daily: { dayStartAt: start, referenceAt: start, referencePrice: 100, status: "available", value: 20, percent: 20 },
  };
  return { ...enrichStock({ id: "test", code: "TEST", shares: 10, costBasis: 40, costBasisCurrency: "EUR" }, quote, "Technologie", rates), ...overrides };
}

test("secondary currency is optional, validated, and cannot duplicate the main currency", () => {
  for (const value of [undefined, null, "", "EUR", "invalid", "usd", {}, 42]) assert.equal(parseSecondaryCurrency(value, "EUR"), null);
  assert.equal(parseSecondaryCurrency("USD", "EUR"), "USD");
  for (const selected of [null, "EUR", "invalid"]) {
    const state = currency("EUR", selected);
    assert.equal(state.secondaryCurrency, null);
    assert.equal(state.fmtSecondary, undefined);
    assert.equal(secondaryStockAmounts(stock(), state), null);
    assert.equal(treemapPositionDescription(stock(), state), "Position");
  }
});

test("secondary price, quantity-based daily amount and P&L convert original currencies independently", () => {
  const state = currency();
  assert.deepEqual(secondaryStockAmounts(stock(), state), {
    price: "48,00 £ GBP", total: "480,00 £ GBP", daily: "+80,00 £ GBP", profit: "+160,00 £ GBP",
  });
  assert.equal(state.fmt(120, "USD"), "60,00 €");
  assert.equal(state.convert(120, "USD"), 60);
  assert.ok(Math.abs(currency("EUR", "USD").convertSecondary!(123, "GBX") - 3.075) < 1e-10);
  const crypto = stock({ assetType: "crypto", shares: 0.5, currency: "EUR", currentPrice: 120, totalValue: 60, totalCost: 40 });
  assert.equal(secondaryStockAmounts(crypto, state)?.total, "48,00 £ GBP");
});

test("signed secondary changes preserve losses, confirmed zeros and unknown daily values", () => {
  const base = stock();
  for (const value of [-20, 0, 20]) {
    const position = stock({ daily: { ...base.daily!, value, percent: value } });
    const text = secondaryStockAmounts(position, currency())!.daily;
    assert.equal(text, `${value > 0 ? "+" : value < 0 ? "-" : ""}${Math.abs(value * 4)},00 £ GBP`);
  }
  assert.equal(secondaryStockAmounts(stock({ totalCost: 600 }), currency())?.profit, "0,00 £ GBP");
  assert.equal(secondaryStockAmounts(stock({ totalCost: 800 }), currency())?.profit, "-160,00 £ GBP");
  assert.equal(secondaryStockAmounts(stock({ quoteStatus: "stale" }), currency())?.daily, "Indisponible GBP");
});

test("missing secondary FX preserves the main value, and a fresh rate snapshot updates equivalents", () => {
  const missing = createCurrencyState({ rates: { EUR: 1, USD: 2 }, status: "fresh" }, "EUR", "GBP");
  assert.equal(missing.fmt(120, "USD"), "60,00 €");
  assert.equal(secondaryStockAmounts(stock(), missing)?.total, "Indisponible GBP");
  const refreshed = currency("EUR", "GBP", { ...rates, GBP: 1 });
  assert.equal(secondaryStockAmounts(stock(), refreshed)?.total, "600,00 £ GBP");
  const stale = createCurrencyState({ rates, status: "stale", updatedAt: "2026-09-18T00:00:00Z" }, "EUR", "GBP");
  assert.equal(stale.status, "stale");
  assert.equal(stale.fmtSecondary!(120, "USD"), "48,00 £ GBP");
});

test("group totals use the existing EUR valuation base and never change areas, weights or performance", () => {
  const positions = [stock(), stock({ id: "eur", currency: "EUR", totalValue: 1200, totalValueEur: 1200, quoteStatus: "stale" })];
  const main = currency("EUR", null), both = currency("EUR", "USD");
  for (const mode of ["daily", "gainloss"] as const) {
    assert.deepEqual(computePortfolioSummary(positions, mode, main.convert), computePortfolioSummary(positions, mode, both.convert));
    for (const grouping of ["category", "sector"] as const) {
      const groups = buildTreemapGroups(positions, positions, grouping, mode, both);
      assert.deepEqual(groups, buildTreemapGroups(positions, positions, grouping, mode, main));
      assert.match(treemapGroupDescription(groups[0], mode, both.fmtSecondary), /3 600,00.*USD/);
      const rects = layoutTreemapTiles(buildTreemapTiles(positions, groups, grouping, null), 500, 500);
      assert.equal(rects[0].w * rects[0].h, 250000);
      assert.ok(treemapTileLabels(rects[0], mode, both.fmt, both.fmtSecondary).some(label => label.text.endsWith("USD")));
    }
  }
});

test("secondary labels fit available tile space and complete values remain in accessible descriptions", () => {
  const position = stock(), state = currency();
  const large = treemapLabels({ x: 0, y: 0, w: 500, h: 500, stock: position }, "daily", state.fmt, state.fmtSecondary);
  assert.ok(large.some(label => label.text === "48,00 £ GBP"));
  assert.ok(large.some(label => label.text === "480,00 £ GBP"));
  for (const label of large.filter(label => label.text.endsWith("GBP"))) {
    assert.ok(label.y > 0 && label.y <= 500 && label.fontSize < 13);
    assert.ok(large.some(primary => primary.y < label.y && label.y - primary.y <= 17));
  }
  const tiny = treemapLabels({ x: 0, y: 0, w: 80, h: 70, stock: position }, "daily", state.fmt, state.fmtSecondary);
  assert.ok(tiny.every(label => !label.text.includes("GBP")));
  const description = treemapPositionDescription(position, state);
  for (const expected of ["60,00", "48,00", "600,00", "480,00", "Jour", "P&L", "GBP"]) assert.ok(description.includes(expected), description);
});
