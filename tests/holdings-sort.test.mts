import test from "node:test";
import assert from "node:assert/strict";
import { convertCurrency, enrichStock, sortHoldings } from "@folioma/core";
import type { HoldingSortKey, UserStock } from "@folioma/shared-types";

const rates = { EUR: 1, USD: 2, GBP: 0.5 };
const convert = (value: number, from: string) => convertCurrency(value, from, "EUR", rates);
const holding = (id: string, values: Partial<UserStock> = {}): UserStock => ({ id, code: id.toUpperCase(), shares: 1, costBasis: 10, ...values });
const ids = (stocks: readonly UserStock[]) => stocks.map(stock => stock.id);
const quote = (stock: UserStock, name: string, currency = "EUR", price = 1, status: "fresh" | "stale" = "fresh") => enrichStock(stock, {
  name, symbol: stock.code, currency, status,
  today: { current: price, open: price, high: price, low: price, volume: 1 },
  previousClose: price, change: { value: 0, percent: 0 }, ticks: [],
}, undefined, rates);

test("holding names use French alphabetical order, code fallback and stable case/accent ties", () => {
  const stocks = [holding("z"), holding("e1"), holding("e2"), holding("a"), holding("delta")];
  const quotes = [quote(stocks[0], "Zèbre"), quote(stocks[1], "Énergie"), quote(stocks[2], "energie"), quote(stocks[3], "Alpha")];
  assert.deepEqual(ids(sortHoldings(stocks, quotes, { key: "name", direction: "asc" }, convert)), ["a", "delta", "e1", "e2", "z"]);
  assert.deepEqual(ids(sortHoldings(stocks, quotes, { key: "name", direction: "desc" }, convert)), ["z", "e1", "e2", "delta", "a"]);
});

test("quantities compare numerically without rounding fractional holdings", () => {
  const stocks = [holding("precise", { shares: 2.10000001 }), holding("twenty", { shares: 20 }), holding("tiny", { shares: 0.00000001 }), holding("rounded", { shares: 2.1 }), holding("three", { shares: 3 })];
  assert.deepEqual(ids(sortHoldings(stocks, [], { key: "shares", direction: "asc" }, convert)), ["tiny", "rounded", "precise", "three", "twenty"]);
  assert.deepEqual(ids(sortHoldings(stocks, [], { key: "shares", direction: "desc" }, convert)), ["twenty", "three", "precise", "rounded", "tiny"]);
});

test("purchase prices use original currencies, legacy EUR and GBX, with full precision and stable converted ties", () => {
  const stocks = [
    holding("usd", { costBasis: 200, costBasisCurrency: "USD" }),
    holding("legacy", { costBasis: 100 }),
    holding("pence", { costBasis: 5000, costBasisCurrency: "GBX" }),
    holding("precise", { costBasis: 99.99999999, costBasisCurrency: "EUR" }),
    holding("zero", { costBasis: 0 }),
    holding("missing-fx", { costBasis: 1, costBasisCurrency: "JPY" }),
    holding("invalid", { costBasis: Infinity }),
  ];
  for (const displayCurrency of ["EUR", "USD", "GBP", "GBX"]) {
    const convertToDisplay = (value: number, from: string) => convertCurrency(value, from, displayCurrency, rates);
    assert.deepEqual(ids(sortHoldings(stocks, [], { key: "costBasis", direction: "asc" }, convertToDisplay)), ["zero", "precise", "usd", "legacy", "pence", "missing-fx", "invalid"]);
    assert.deepEqual(ids(sortHoldings(stocks, [], { key: "costBasis", direction: "desc" }, convertToDisplay)), ["usd", "legacy", "pence", "precise", "zero", "missing-fx", "invalid"]);
  }
});

test("current values compare converted holding totals, including stale and zero quotes, with unavailable values last", () => {
  const stocks = [holding("usd", { shares: 2 }), holding("missing"), holding("eur"), holding("pence"), holding("stale"), holding("zero"), holding("missing-fx"), holding("invalid")];
  const quotes = [
    quote(stocks[0], "Dollar", "USD", 90),
    quote(stocks[2], "Euro", "EUR", 100),
    quote(stocks[3], "Pence", "GBX", 4000),
    quote(stocks[4], "Ancien cours", "EUR", 110, "stale"),
    quote(stocks[5], "Zéro", "EUR", 0),
    quote(stocks[6], "Sans conversion", "JPY", 1),
    quote(stocks[7], "Invalide", "EUR", Infinity),
  ];
  assert.deepEqual(ids(sortHoldings(stocks, quotes, { key: "totalValue", direction: "asc" }, convert)), ["zero", "pence", "usd", "eur", "stale", "missing", "missing-fx", "invalid"]);
  assert.deepEqual(ids(sortHoldings(stocks, quotes, { key: "totalValue", direction: "desc" }, convert)), ["stale", "eur", "usd", "pence", "zero", "missing", "missing-fx", "invalid"]);
});

test("nonfinite quantities remain last in either direction and unavailable-only lists stay stable", () => {
  const stocks = [holding("nan", { shares: NaN }), holding("one"), holding("positive", { shares: Infinity }), holding("small", { shares: 0.1 }), holding("negative", { shares: -Infinity })];
  assert.deepEqual(ids(sortHoldings(stocks, [], { key: "shares", direction: "asc" }, convert)), ["small", "one", "nan", "positive", "negative"]);
  assert.deepEqual(ids(sortHoldings(stocks, [], { key: "shares", direction: "desc" }, convert)), ["one", "small", "nan", "positive", "negative"]);
  for (const direction of ["asc", "desc"] as const) {
    assert.deepEqual(sortHoldings(stocks, [], { key: "totalValue", direction }, convert), stocks);
  }
});

test("sorting and resetting preserve the source order, quote objects and holding references", () => {
  const stocks = Object.freeze([Object.freeze(holding("b", { shares: 2 })), Object.freeze(holding("a")), Object.freeze(holding("c"))]);
  const quotes = Object.freeze(stocks.map(stock => Object.freeze(quote(stock, stock.code))));
  const before = structuredClone({ stocks, quotes });
  const keys: HoldingSortKey[] = ["name", "shares", "costBasis", "totalValue"];
  for (const key of keys) {
    for (const direction of ["asc", "desc"] as const) {
      const sorted = sortHoldings(stocks, quotes, { key, direction }, convert);
      assert.notEqual(sorted, stocks);
      assert.ok(sorted.every(stock => stocks.includes(stock)));
    }
  }
  assert.deepEqual({ stocks, quotes }, before);
  const reset = sortHoldings(stocks, quotes, null, convert);
  assert.deepEqual(reset, stocks);
  assert.notEqual(reset, stocks);
  assert.deepEqual(sortHoldings([], [], { key: "name", direction: "asc" }, convert), []);
});
