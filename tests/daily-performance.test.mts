import test from "node:test";
import assert from "node:assert/strict";
import { localDay, watchLocalDay, enrichStock, computePortfolioSummary, dailyCoverageLabel, dailyValue, dailyPercent, formatDailyChange, formatDailyPercent, lastSessionLabel, buildWidgetData, buildEurSnapshot, percentToColor, getColor } from "@folioma/core";
import { createQuoteService, createRemoteQuotes, boursoramaTime, boursoramaReference, withDaily, dayStart, quoteKey, QUOTE_TTL_MS } from "@folioma/market-data";
import { createApiClient } from "@folioma/api-client";
import type { StockQuote, UserStock, MarketStorage } from "@folioma/shared-types";
import { dayStartAtSchema } from "../apps/backend/src/schemas/quote.schema.js";

const sunday = Date.parse("2026-09-20T12:00:00Z");
const sundayStart = "2026-09-20T00:00:00.000Z";
const fridayClose = "2026-09-18T20:00:00.000Z";
const holding: UserStock = { id: "stock", code: "TEST", shares: 10, costBasis: 80, costBasisCurrency: "EUR", assetType: "stock" };
const quote: StockQuote = {
  name: "Test", symbol: "TEST", currency: "EUR", today: { current: 100, open: 96, high: 102, low: 96, volume: 100 },
  previousClose: 95, change: { value: 5, percent: 5 / 95 * 100 }, ticks: [], status: "fresh", fetchedAt: new Date(sunday).toISOString(), quotedAt: fridayClose, sessionDate: "2026-09-18",
};
const rates = { EUR: 1, USD: 2, GBP: 0.8 };
const identity = (value: number) => value;
const page = '<title>TEST Cours Action T</title><span class="c-faceplate__price-currency"> EUR</span>{"fv_code_isin":"FR0000000000_T","fv_bourse_label":"Euronext Paris","page_cat3":"stock"}';
const chart = (current = 100, d = 2609181319) => ({ d: [{ c: current, var: 5, o: 96, h: 102, l: 95, v: 100, qt: [{ d, c: current }] }] });
const history = (rows: Array<{ d: number; c: number }>) => ({ d: { QuoteTab: rows } });
function memory() {
  const data = new Map<string, unknown>();
  const storage: MarketStorage = { get: async (key) => structuredClone(data.get(key)), set: async (key, value) => { data.set(key, structuredClone(value)); } };
  return { data, storage };
}
function inTimezone<T>(zone: string, run: () => T): T {
  const before = process.env.TZ;
  process.env.TZ = zone;
  try { return run(); } finally { if (before === undefined) delete process.env.TZ; else process.env.TZ = before; }
}

test("weekend total excludes Friday +50 while retaining all holdings in the denominator", () => {
  const stock = enrichStock(holding, withDaily(quote, sundayStart), undefined, rates);
  const cryptoQuote = withDaily({ ...quote, today: { ...quote.today, current: 102 }, quotedAt: new Date(sunday - 1000).toISOString() }, sundayStart, { price: 100, at: sundayStart });
  const crypto = enrichStock({ ...holding, id: "crypto", assetType: "crypto" }, cryptoQuote, undefined, rates);
  const summary = computePortfolioSummary([stock, crypto], "daily", identity, [stock, crypto], sundayStart);
  assert.equal(summary.totalValue, 2020);
  assert.equal(summary.changeValue, 20);
  assert.equal(summary.changePct, 1);
  assert.equal(dailyValue(stock, sundayStart), 0);
  assert.equal(dailyPercent(stock, sundayStart), 0);
  assert.match(lastSessionLabel(stock)!, /Dernière séance · 18\/09\/2026 : \+5.26%/);
  assert.equal(lastSessionLabel(crypto), null);
  assert.equal(computePortfolioSummary([stock], "daily", identity, [stock], sundayStart).changeValue, 0);
  assert.equal(computePortfolioSummary([stock], "gainloss", identity).changeValue, 200);
  assert.equal(buildEurSnapshot([stock], rates).stockSnapshots.stock.v, 1000);
});

test("same-session gain is retained after close, then resets over weekend and pre-open", () => {
  const friday = "2026-09-18T00:00:00.000Z";
  const afterClose = { ...quote, fetchedAt: "2026-09-18T21:00:00.000Z" };
  assert.equal(withDaily(afterClose, friday, { price: 95, at: "2026-09-17T20:00:00Z" }).daily?.value, 5);
  for (const start of ["2026-09-19T00:00:00.000Z", sundayStart, "2026-09-21T00:00:00.000Z", "2026-09-22T00:00:00.000Z"]) {
    assert.equal(withDaily({ ...quote, fetchedAt: new Date(Date.parse(start) + 7 * 3600000).toISOString() }, start).daily?.value, 0);
  }
  const monday = withDaily({ ...quote, fetchedAt: "2026-09-21T15:00:00Z", quotedAt: "2026-09-21T14:59:00Z", today: { ...quote.today, current: 103 } }, "2026-09-21T00:00:00.000Z", { price: 100, at: fridayClose });
  assert.equal(monday.daily?.value, 3);
});

test("daily total is unavailable when no holding can be calculated, with value and P&L retained", () => {
  const current = { ...quote, quotedAt: new Date(sunday - 1000).toISOString() };
  for (const q of [withDaily(current, sundayStart), withDaily({ ...quote, status: "stale" }, sundayStart), { ...quote }]) {
    const stock = enrichStock(holding, q, undefined, rates);
    const result = computePortfolioSummary([stock], "daily", identity, [stock], sundayStart);
    assert.equal(result.totalValue, 1000);
    assert.ok(Number.isNaN(result.changeValue));
    assert.equal(formatDailyChange(result.changeValue, result.changePct, "EUR"), "—");
    assert.equal(formatDailyPercent(dailyPercent(stock, sundayStart)), "—");
    assert.equal(computePortfolioSummary([stock], "gainloss", identity).changeValue, 200);
  }
  const known = enrichStock(holding, withDaily(quote, sundayStart), undefined, rates);
  const missing = { ...holding, id: "missing" };
  assert.equal(computePortfolioSummary([known], "daily", identity, [holding, missing], sundayStart).changeValue, 0);
  assert.equal(computePortfolioSummary([known], "daily", identity, [holding, missing], sundayStart).totalValue, 1000);
  assert.ok(Number.isNaN(computePortfolioSummary([known], "daily", () => NaN, [holding], sundayStart).changePct));
  assert.ok(Number.isNaN(computePortfolioSummary([], "daily", identity, [holding], sundayStart).changeValue));
});

test("a missing daily reference does not hide another holding's gain or dilute its percentage", () => {
  const stock = enrichStock(holding, withDaily({ ...quote, quotedAt: new Date(sunday).toISOString() }, sundayStart), undefined, rates);
  const crypto = enrichStock({ ...holding, id: "crypto", assetType: "crypto" }, withDaily({ ...quote, today: { ...quote.today, current: 102 }, quotedAt: new Date(sunday).toISOString() }, sundayStart, { price: 100, at: sundayStart }), undefined, rates);
  const summary = computePortfolioSummary([stock, crypto], "daily", identity, [stock, crypto], sundayStart);
  assert.equal(summary.totalValue, 2020);
  assert.equal(summary.changeValue, 20);
  assert.equal(summary.changePct, 2);
  assert.deepEqual(summary.dailyCoverage, { available: 1, total: 2 });
  assert.equal(dailyCoverageLabel(summary), "Partiel · 1/2 positions");
  assert.equal(summary.partial, false, "the valuation is complete even though the daily gain is partial");
  assert.ok(Number.isNaN(dailyValue(stock, sundayStart)));
  assert.equal(computePortfolioSummary([stock, crypto], "gainloss", identity).changeValue, 420);
  const filtered = computePortfolioSummary([crypto], "daily", identity, [crypto], sundayStart);
  assert.equal(filtered.changeValue, 20);
  assert.deepEqual(filtered.dailyCoverage, { available: 1, total: 1 });
  assert.equal(dailyCoverageLabel(filtered), null);
});

test("partial daily totals support losses and confirmed zeros without treating unknowns as zero", () => {
  const unknown = enrichStock({ ...holding, id: "unknown" }, quote, undefined, rates);
  for (const current of [98, 100, 102]) {
    const known = enrichStock(holding, withDaily({ ...quote, today: { ...quote.today, current }, quotedAt: new Date(sunday).toISOString() }, sundayStart, { price: 100, at: sundayStart }), undefined, rates);
    const summary = computePortfolioSummary([known, unknown], "daily", identity, [known, unknown], sundayStart);
    assert.equal(summary.changeValue, (current - 100) * 10);
    assert.equal(summary.changePct, current - 100);
    assert.deepEqual(summary.dailyCoverage, { available: 1, total: 2 });
  }
  const closed = enrichStock(holding, withDaily(quote, sundayStart), undefined, rates);
  const missing = { ...holding, id: "missing" };
  const partialZero = computePortfolioSummary([closed], "daily", identity, [closed, missing], sundayStart);
  assert.equal(partialZero.totalValue, 1000);
  assert.equal(partialZero.changeValue, 0);
  assert.equal(partialZero.changePct, 0);
  assert.deepEqual(partialZero.dailyCoverage, { available: 1, total: 2 });
  assert.equal(partialZero.partial, true);
});

test("a stale, legacy or obsolete quote is excluded while other daily gains stay visible", () => {
  const availableQuote = withDaily({ ...quote, today: { ...quote.today, current: 102 }, quotedAt: new Date(sunday).toISOString() }, sundayStart, { price: 100, at: sundayStart });
  const known = enrichStock(holding, availableQuote, undefined, rates);
  for (const unavailableQuote of [{ ...availableQuote, status: "stale" as const }, quote, { ...availableQuote, daily: { ...availableQuote.daily!, dayStartAt: "2026-09-19T00:00:00.000Z" } }, { ...availableQuote, daily: { ...availableQuote.daily!, dayStartAt: "2026-09-20T07:00:00.000Z" } }]) {
    const unknown = enrichStock({ ...holding, id: "unknown" }, unavailableQuote, undefined, rates);
    const summary = computePortfolioSummary([known, unknown], "daily", identity, [known, unknown], sundayStart);
    assert.equal(summary.changeValue, 20);
    assert.equal(summary.changePct, 2);
    assert.deepEqual(summary.dailyCoverage, { available: 1, total: 2 });
  }
  const expired = computePortfolioSummary([known], "daily", identity, [known], "2026-09-21T00:00:00.000Z");
  assert.ok(Number.isNaN(expired.changeValue));
  assert.equal(dailyCoverageLabel(expired), "Jour indisponible");
});

test("partial daily totals convert both sides with current FX and exclude only unconvertible holdings", () => {
  const usd = enrichStock(holding, withDaily({ ...quote, currency: "USD", today: { ...quote.today, current: 204 }, quotedAt: new Date(sunday).toISOString() }, sundayStart, { price: 200, at: sundayStart }), undefined, rates);
  const closed = enrichStock({ ...holding, id: "closed" }, withDaily(quote, sundayStart), undefined, rates);
  const unknownFx = { ...closed, id: "fx", currency: "JPY" };
  const summary = computePortfolioSummary([usd, closed, unknownFx], "daily", (value, currency) => value / ({ EUR: 1, USD: 2 }[currency] ?? NaN), [usd, closed, unknownFx], sundayStart);
  assert.equal(summary.totalValue, 2020);
  assert.equal(summary.changeValue, 20);
  assert.equal(summary.changePct, 1);
  assert.deepEqual(summary.dailyCoverage, { available: 2, total: 3 });
  assert.equal(summary.partial, true);
});

test("all missing holdings remain unavailable and an empty portfolio is complete", () => {
  const missing = computePortfolioSummary([], "daily", identity, [holding], sundayStart);
  assert.ok(Number.isNaN(missing.totalValue));
  assert.ok(Number.isNaN(missing.changeValue));
  assert.deepEqual(missing.dailyCoverage, { available: 0, total: 1 });
  const empty = computePortfolioSummary([], "daily", identity, [], sundayStart);
  assert.equal(empty.changeValue, 0);
  assert.equal(empty.changePct, 0);
  assert.deepEqual(empty.dailyCoverage, { available: 0, total: 0 });
  assert.equal(dailyCoverageLabel(empty), null);
});

test("widget partial totals carry the same coverage and subset percentage", () => {
  inTimezone("UTC", () => {
    const known = enrichStock(holding, withDaily({ ...quote, today: { ...quote.today, current: 102 }, quotedAt: new Date(sunday).toISOString() }, sundayStart, { price: 100, at: sundayStart }), undefined, rates);
    const unknown = enrichStock({ ...holding, id: "unknown" }, quote, undefined, rates);
    const widget = buildWidgetData([known, unknown], "Test", "daily", [known, unknown], { rates, status: "fresh" }, sunday);
    assert.equal(widget.totalValue, 2020);
    assert.equal(widget.dailyChangePercent, 2);
    assert.match(widget.statusLabel, /Partiel · 1\/2 positions/);
    assert.match(widget.statusLabel, /positions disponibles uniquement/);
    assert.equal(widget.rects.find((rect) => rect.percent === null)?.color, "#4b4b4b");
    const expired = buildWidgetData([known, unknown], "Test", "daily", [known, unknown], { rates, status: "fresh" }, sunday + 86400000);
    assert.equal(expired.dailyChangePercent, null);
    assert.equal(expired.totalValue, 2020);
    assert.ok(expired.rects.every((rect) => rect.percent === null));
  });
});

test("retrieval time cannot masquerade as market time and old data cannot establish today's zero", () => {
  assert.equal(withDaily({ ...quote, quotedAt: undefined }, sundayStart).daily?.status, "unavailable");
  assert.equal(withDaily({ ...quote, quotedAt: "invalid" }, sundayStart).daily?.status, "unavailable");
  assert.equal(withDaily({ ...quote, quotedAt: "2026-09-21T00:00:00Z" }, sundayStart).daily?.status, "unavailable");
  assert.equal(withDaily({ ...quote, fetchedAt: "2026-09-19T23:59:59Z" }, sundayStart).daily?.status, "unavailable");
  const active = { ...quote, quotedAt: new Date(sunday - 1000).toISOString() };
  for (const reference of [{ price: 0, at: sundayStart }, { price: NaN, at: sundayStart }, { price: 95, at: "2026-09-20T01:00:00Z" }]) assert.equal(withDaily(active, sundayStart, reference).daily?.status, "unavailable");
});

test("daily performance tolerates at most five seconds of provider clock lead without changing timestamps", () => {
  const reference = { price: 95, at: sundayStart };
  for (const offset of [-1, 0, 1, 262, 477, 505, 5000, 5001, 60_000]) {
    const current = { ...quote, quotedAt: new Date(sunday + offset).toISOString() };
    const result = withDaily(current, sundayStart, reference);
    assert.equal(result.daily?.status, offset <= 5000 ? "available" : "unavailable", `${offset} ms`);
    assert.equal(result.daily?.value, offset <= 5000 ? 5 : null);
    assert.equal(result.daily?.referencePrice, offset <= 5000 ? 95 : null);
    assert.equal(result.quotedAt, current.quotedAt);
    assert.equal(result.fetchedAt, current.fetchedAt);
    assert.equal(result.today.current, current.today.current);
  }
});

test("clock tolerance cannot make stale quotes, invalid times or missing midnight references usable", () => {
  const current: StockQuote = { ...quote, quotedAt: new Date(sunday + 505).toISOString() };
  const reference = { price: 95, at: sundayStart };
  for (const invalid of [
    { ...current, status: "stale" as const },
    { ...current, fetchedAt: undefined },
    { ...current, fetchedAt: "invalid" },
    { ...current, quotedAt: undefined },
    { ...current, quotedAt: "invalid" },
    { ...current, fetchedAt: "2026-09-19T23:59:59.900Z", quotedAt: sundayStart },
  ]) {
    assert.equal(withDaily(invalid, sundayStart, reference).daily?.status, "unavailable");
  }
  for (const invalid of [undefined, { price: 0, at: sundayStart }, { price: 95, at: "invalid" }, { price: 95, at: "2026-09-20T00:00:00.001Z" }]) {
    assert.equal(withDaily(current, sundayStart, invalid).daily?.status, "unavailable");
  }
  assert.throws(() => dayStart("2026-09-20T12:00:00.000Z", sunday - 505), "clock tolerance does not relax requested day boundaries");
});

test("local midnight uses the device zone, including fractional offsets and DST day lengths", () => {
  const cases = [
    ["Europe/Paris", "2026-09-19T22:00:00.000Z"], ["America/Los_Angeles", "2026-09-20T07:00:00.000Z"],
    ["Asia/Tokyo", "2026-09-19T15:00:00.000Z"], ["Asia/Kathmandu", "2026-09-19T18:15:00.000Z"],
  ];
  for (const [zone, expected] of cases) inTimezone(zone, () => assert.equal(localDay(sunday).dayStartAt, expected));
  for (const [zone, spring, autumn] of [["Europe/Paris", "2026-03-29T12:00:00Z", "2026-10-25T12:00:00Z"], ["America/Los_Angeles", "2026-03-08T12:00:00Z", "2026-11-01T12:00:00Z"]]) {
    inTimezone(zone, () => {
      for (const [at, hours] of [[spring, 23], [autumn, 25]] as const) {
        const day = localDay(Date.parse(at));
        assert.equal((Date.parse(day.dayEndAt) - Date.parse(day.dayStartAt)) / 3600000, hours);
      }
    });
  }
  assert.throws(() => dayStart("2026-09-21T00:00:00Z", sunday));
  assert.throws(() => dayStart("2026-09-18T00:00:00Z", sunday));
  assert.equal(dayStart(undefined, sunday), sundayStart);
});

test("Boursorama timestamps encode Paris minutes, not HHMM, and reject invalid/ambiguous times", () => {
  assert.equal(new Date(boursoramaTime(2609180930)!).toISOString(), "2026-09-18T13:30:00.000Z");
  assert.equal(new Date(boursoramaTime(2601160930)!).toISOString(), "2026-01-16T14:30:00.000Z");
  assert.equal(new Date(boursoramaTime(2609180540)!).toISOString(), "2026-09-18T07:00:00.000Z");
  for (const value of [2609181440, 2602310000, 2613320000, 2603290150, 2610250150, "2609180930", NaN]) assert.equal(boursoramaTime(value), undefined);
});

test("a local midnight during a foreign trading session uses a completed intraday candle", () => {
  const start = "2026-09-17T15:00:00.000Z"; // Midnight in Tokyo.
  const reference = boursoramaReference(history([{ d: 2609171018, c: 97 }, { d: 2609171019, c: 98 }, { d: 2609171020, c: 500 }, { d: 2609171319, c: 100 }]), start);
  assert.deepEqual(reference, { price: 98, at: start });
  const result = withDaily({ ...quote, quotedAt: "2026-09-17T20:00:00Z", fetchedAt: "2026-09-18T02:00:00Z" }, start, reference);
  assert.equal(result.daily?.value, 2);
  assert.equal(boursoramaReference([], start), undefined);
  assert.equal(boursoramaReference(history([{ d: 2609171020, c: 99 }]), start), undefined);
});

test("reference prices are scaled exactly once for GBX and converted using current FX", () => {
  const raw = withDaily({ ...quote, currency: "GBX", today: { ...quote.today, current: 120 }, quotedAt: new Date(sunday - 1).toISOString() }, sundayStart, { price: 100, at: sundayStart });
  const stock = enrichStock({ ...holding, costBasisCurrency: "GBP", costBasis: 1 }, raw, undefined, rates);
  assert.equal(stock.daily?.referencePrice, 1);
  assert.equal(stock.daily?.value, 0.2);
  const result = computePortfolioSummary([stock], "daily", (n) => n / 0.8, [stock], sundayStart);
  assert.ok(Math.abs(result.changeValue - 2.5) < 1e-10);
  assert.ok(Math.abs(result.changePct - 20) < 1e-10);
});

test("day and timezone changes make old daily metadata unusable immediately, including widget payloads", (t) => {
  t.mock.method(Date, "now", () => sunday);
  inTimezone("UTC", () => {
    const stock = enrichStock(holding, withDaily(quote, sundayStart), undefined, rates);
    assert.equal(getColor(stock, "daily"), percentToColor(0));
    const widget = buildWidgetData([stock], "Weekend", "daily", [stock], { rates, status: "fresh" }, sunday);
    assert.equal(widget.dailyChangePercent, 0);
    assert.equal(widget.rects[0].percent, 0);
    assert.match(widget.statusLabel, /Données du/);
    assert.equal(widget.dayEndAt, "2026-09-21T00:00:00.000Z");
    const expired = buildWidgetData([stock], "Weekend", "daily", [stock], { rates, status: "fresh" }, sunday + 86400000);
    assert.equal(expired.dailyChangePercent, null);
    assert.equal(expired.rects[0].percent, null);
    assert.equal(expired.totalValue, 1000);
    assert.ok(Number.isNaN(dailyValue(stock, "2026-09-20T07:00:00.000Z")));
  });
});

test("stock provider preserves raw session change and skips history for a confirmed weekend quote", async () => {
  const { data, storage } = memory();
  const calls: string[] = [];
  const service = createQuoteService({ now: () => sunday, storage, fetch: async (input) => {
    const url = String(input); calls.push(url);
    return url.includes("UpdateCharts") ? Response.json(chart()) : new Response(page);
  } });
  const value = await service.getQuote(holding, sundayStart);
  assert.equal(value?.quotedAt, fridayClose);
  assert.equal(value?.daily?.value, 0);
  assert.equal(value?.change.value, 5);
  assert.equal(value?.sessionDate, "2026-09-18");
  assert.equal(calls.length, 2);
  const stored = data.get(quoteKey(holding.code)) as StockQuote;
  assert.equal(stored.daily, undefined);
  assert.equal(stored.change.value, 5);
});

test("missing intraday history keeps a valid current quote; reference recovery and persistence work", async () => {
  const now = Date.parse("2026-09-18T22:00:00Z"), start = "2026-09-18T00:00:00.000Z";
  const { storage } = memory();
  let missing = true, historyCalls = 0;
  const fetcher: typeof fetch = async (input, init) => {
    const url = String(input);
    if (url.includes("UpdateCharts")) return Response.json(chart());
    if (url.includes("GetTicksEOD")) {
      const headers = new Headers(init?.headers);
      assert.equal(headers.get("X-Requested-With"), "XMLHttpRequest");
      assert.equal(headers.get("Referer"), "https://www.boursorama.com/");
      historyCalls++;
      return Response.json(missing ? [] : history([{ d: 2609171319, c: 95 }, { d: 2609181319, c: 100 }]));
    }
    return new Response(page);
  };
  const service = createQuoteService({ now: () => now, storage, fetch: fetcher });
  const failed = await service.getQuote(holding, start);
  assert.equal(failed?.status, "fresh");
  assert.equal(failed?.today.current, 100);
  assert.equal(failed?.daily?.status, "unavailable");
  missing = false;
  const [a, b] = await Promise.all([service.getQuote(holding, start), service.getQuote(holding, start)]);
  assert.equal(a?.daily?.value, 5);
  assert.deepEqual(a, b);
  assert.equal(historyCalls, 3, "try both history lengths during the outage, then share the successful retry");
  const restarted = createQuoteService({ now: () => now, storage, fetch: async () => { throw new Error("No network required"); } });
  assert.equal((await restarted.getQuote(holding, start))?.daily?.value, 5);
});

test("crypto reference is the candle before local midnight, independent of UTC daily and rolling change", async () => {
  const now = Date.parse("2026-09-20T12:00:00Z"), start = "2026-09-20T07:00:00.000Z";
  let minuteRequests = 0;
  const service = createQuoteService({ now: () => now, fetch: async (input) => {
    const url = new URL(String(input));
    if (url.pathname.startsWith("/api/v3/")) assert.equal(url.origin, "https://data-api.binance.vision");
    if (url.searchParams.get("symbol") === "EURUSDT") return Response.json({ price: "2" });
    if (url.pathname.endsWith("24hr")) return Response.json({ lastPrice: "204", prevClosePrice: "500", closeTime: now - 1 });
    if (url.pathname.endsWith("klines") && url.searchParams.get("interval") === "1m") {
      minuteRequests++;
      assert.equal(url.searchParams.get("startTime"), String(Date.parse(start) - 60000));
      assert.equal(url.searchParams.get("endTime"), String(Date.parse(start) - 1));
      return Response.json([[Date.parse(start) - 60000, "199", "201", "198", "200", "10", Date.parse(start) - 1]]);
    }
    if (url.pathname.endsWith("klines")) return Response.json([[0, "150", "210", "140", "204", "10"]]);
    return Response.json({ data: [] });
  } });
  const value = await service.getQuote({ code: "BTC", assetType: "crypto" }, start);
  assert.equal(value?.today.current, 102);
  assert.equal(value?.daily?.value, 2);
  assert.equal(value?.daily?.percent, 2);
  assert.equal(value?.change.value, 27);
  await service.getQuote({ code: "BTC", assetType: "crypto" }, start);
  assert.equal(minuteRequests, 1);
});

test("BTC reference retrieval is not blocked by other crypto quotes in the batch", async () => {
  const { data, storage } = memory();
  data.set(quoteKey("BTC", "crypto"), { ...quote, symbol: "BTCUSDT", quotedAt: new Date(sunday - 1).toISOString(), usdtPerEur: 2 });
  let release!: () => void, ready!: () => void, active = 0;
  const blocked = new Promise<void>((resolve) => { release = resolve; });
  const occupied = new Promise<void>((resolve) => { ready = resolve; });
  const service = createQuoteService({ now: () => sunday, storage, referenceTimeoutMs: 50, fetch: async (input) => {
    const url = new URL(String(input));
    if (url.searchParams.get("interval") === "1m") return Response.json([[Date.parse(sundayStart) - 60000, "195", "197", "195", "196", "10", Date.parse(sundayStart) - 1]]);
    if (++active === 3) ready();
    await blocked;
    if (url.searchParams.get("symbol") === "EURUSDT") return Response.json({ price: "2" });
    if (url.pathname.endsWith("24hr")) return Response.json({ lastPrice: "204", prevClosePrice: "200", closeTime: sunday - 1 });
    if (url.pathname.endsWith("klines")) return Response.json([[0, "200", "210", "190", "204", "10"]]);
    return Response.json({ data: [] });
  } });
  const otherQuotes = service.fetchQuotes([{ code: "ETH", assetType: "crypto" }, { code: "SOL", assetType: "crypto" }], sundayStart);
  try {
    await occupied;
    const btc = await service.getQuote({ code: "BTC", assetType: "crypto" }, sundayStart);
    assert.equal(btc?.daily?.status, "available");
    assert.equal(btc?.daily?.value, 2);
  } finally { release(); await otherQuotes; }
});

test("legacy crypto prices missing market time or conversion rate refresh immediately", async () => {
  for (const missing of ["quotedAt", "usdtPerEur"] as const) {
    const { data, storage } = memory();
    const legacy: StockQuote = { ...quote, symbol: "BTCUSDT", quotedAt: new Date(sunday - 1).toISOString(), usdtPerEur: 2 };
    delete legacy[missing];
    data.set(quoteKey("BTC", "crypto"), legacy);
    let ticks = 0;
    const service = createQuoteService({ now: () => sunday, storage, fetch: async (input) => {
      const url = new URL(String(input));
      if (url.searchParams.get("symbol") === "EURUSDT") return Response.json({ price: "2" });
      if (url.pathname.endsWith("24hr")) { ticks++; return Response.json({ lastPrice: "204", prevClosePrice: "200", closeTime: sunday - 1 }); }
      if (url.searchParams.get("interval") === "1m") return Response.json([[Date.parse(sundayStart) - 60000, "199", "201", "198", "200", "10", Date.parse(sundayStart) - 1]]);
      if (url.pathname.endsWith("klines")) return Response.json([[0, "200", "210", "190", "204", "10"]]);
      return Response.json({ data: [] });
    } });
    const btc = await service.getQuote({ code: "BTC", assetType: "crypto" }, sundayStart);
    assert.equal(ticks, 1, `${missing} must not wait for the five-minute cache expiry`);
    assert.equal(btc?.daily?.value, 2);
  }
});

test("a failed or mismatched BTC reference stays unavailable, preserves price and can recover", async () => {
  for (const failure of ["outage", "wrong minute", "unfinished candle"]) {
    const { data, storage } = memory();
    data.set(quoteKey("BTC", "crypto"), { ...quote, symbol: "BTCUSDT", quotedAt: new Date(sunday - 1).toISOString(), usdtPerEur: 2 });
    let recovered = false;
    const end = Date.parse(sundayStart) - 1;
    const service = createQuoteService({ now: () => sunday, storage, sleep: async () => {}, fetch: async () => {
      if (!recovered && failure === "outage") return new Response("Unavailable", { status: 503 });
      return Response.json([[end - 59999 - (!recovered && failure === "wrong minute" ? 60000 : 0), "195", "197", "195", "196", "10", end + (!recovered && failure === "unfinished candle" ? 60000 : 0)]]);
    } });
    const request = { code: "BTC", assetType: "crypto" };
    const missing = await service.getQuote(request, sundayStart);
    assert.equal(missing?.status, "fresh");
    assert.equal(missing?.today.current, 100);
    assert.equal(missing?.daily?.value, null);
    assert.equal(missing?.daily?.status, "unavailable");
    recovered = true;
    assert.equal((await service.getQuote(request, sundayStart))?.daily?.value, 2);
  }
});

test("midnight forces a raw quote refresh even within its five-minute TTL", async () => {
  let now = Date.parse("2026-09-18T23:59:59Z"), calls = 0;
  const service = createQuoteService({ now: () => now, fetch: async (input) => {
    if (String(input).includes("UpdateCharts")) { calls++; return Response.json(chart()); }
    if (String(input).includes("GetTicksEOD")) return Response.json(history([{ d: 2609171319, c: 95 }, { d: 2609181319, c: 100 }]));
    return new Response(page);
  } });
  assert.equal((await service.getQuote(holding, "2026-09-18T00:00:00.000Z"))?.daily?.value, 5);
  now += 2000;
  assert.equal((await service.getQuote(holding, "2026-09-19T00:00:00.000Z"))?.daily?.value, 0);
  assert.equal(calls, 2);
});

test("remote cache never reuses daily results for another day or timezone, and preserves price offline", async () => {
  const { storage, data } = memory();
  data.set(quoteKey(holding.code), { ...quote, fetchedAt: new Date(sunday).toISOString() });
  let calls = 0, offline = false;
  const remote = createRemoteQuotes(async (_requests, start) => { calls++; if (offline) throw new Error("offline"); return [withDaily(quote, start!)]; }, storage, () => sunday);
  const first = await remote([holding], sundayStart);
  assert.equal(calls, 1, "legacy cache needs a dated daily reference");
  assert.equal(first[0]?.daily?.value, 0);
  await remote([holding], sundayStart);
  assert.equal(calls, 1);
  const localStart = "2026-09-20T07:00:00.000Z";
  assert.equal((await remote([holding], localStart))[0]?.daily?.dayStartAt, localStart);
  assert.equal(calls, 2);
  offline = true;
  const fallback = await remote([holding], sundayStart);
  assert.equal(fallback[0]?.today.current, 100);
  assert.equal(fallback[0]?.status, "stale");
  assert.equal(fallback[0]?.daily?.value, null);
});

test("API client includes viewer midnight in authenticated and public-share requests", async (t) => {
  t.mock.method(Date, "now", () => sunday);
  const urls: string[] = [], bodies: Record<string, unknown>[] = [];
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    urls.push(String(input));
    if (init?.body) bodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
    return Response.json(String(input).includes("/share/") ? { portfolioName: "Shared", stocks: [], sharedAt: new Date(sunday).toISOString(), expiresAt: null } : { quotes: [withDaily(quote, sundayStart)] });
  });
  const client = createApiClient({ baseUrl: "https://folioma.test/api", deviceLabel: "test", storage: {
    get: async () => ({ tokens: { accessToken: "fixture", refreshToken: "fixture", expiresAt: sunday + 3600000 }, user: { id: 1, email: "test@example.test", tier: "free" } }), set: async () => {}, clear: async () => {},
  } });
  await client.fetchQuotes([holding], sundayStart);
  assert.equal(bodies[0].dayStartAt, sundayStart);
  await client.getSharedPortfolio("token", "2026-09-20T07:00:00.000Z");
  assert.equal(new URL(urls[1]).searchParams.get("dayStartAt"), "2026-09-20T07:00:00.000Z");
});

test("incomplete or corrupt intraday history cannot silently reuse an older baseline", () => {
  const start = "2026-09-17T15:00:00.000Z";
  assert.equal(boursoramaReference(history([{ d: 2609171019, c: 98 }]), start), undefined);
  assert.equal(boursoramaReference(history([{ d: 2609171018, c: 97 }, { d: 2609171019, c: NaN }, { d: 2609171020, c: 99 }]), start), undefined);
});

test("a slow reference cannot withhold a successfully retrieved current price", async () => {
  const now = Date.parse("2026-09-18T22:00:00Z"), start = "2026-09-18T00:00:00.000Z";
  let release!: () => void;
  const wait = new Promise<void>((resolve) => { release = resolve; });
  const service = createQuoteService({ now: () => now, referenceTimeoutMs: 5, fetch: async (input) => {
    if (String(input).includes("UpdateCharts")) return Response.json(chart());
    if (String(input).includes("GetTicksEOD")) { await wait; return Response.json(history([{ d: 2609171319, c: 95 }, { d: 2609181319, c: 100 }])); }
    return new Response(page);
  } });
  const value = await service.getQuote(holding, start);
  assert.equal(value?.today.current, 100);
  assert.equal(value?.status, "fresh");
  assert.equal(value?.daily?.status, "unavailable");
  release();
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal((await service.getQuote(holding, start))?.daily?.value, 5);
});

test("local day watcher detects midnight and timezone changes when resuming", () => {
  let now = sunday;
  let refreshes = 0;
  inTimezone("UTC", () => {
    const watcher = watchLocalDay(() => refreshes++, () => now);
    try {
      assert.equal(watcher.check(), false);
      now += 12 * 3600000;
      assert.equal(watcher.check(), true);
      assert.equal(watcher.check(), false);
      inTimezone("America/Los_Angeles", () => assert.equal(watcher.check(), true));
      assert.equal(refreshes, 2);
    } finally { watcher.stop(); }
  });
});

test("API boundary validation permits defaults and local offsets, rejects invalid requests", (t) => {
  t.mock.method(Date, "now", () => sunday);
  for (const value of [undefined, sundayStart, "2026-09-20T00:00:00+05:45"]) assert.equal(dayStartAtSchema.safeParse(value).success, true);
  for (const value of [null, [], "invalid", "2026-09-20", "2026-09-20T00:00:01Z", "2026-09-18T00:00:00Z", "2026-09-21T00:00:00Z"]) assert.equal(dayStartAtSchema.safeParse(value).success, false);
  assert.equal(formatDailyChange(0, 0, "EUR").includes("+"), false);
});
