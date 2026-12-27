import test from "node:test";
import assert from "node:assert/strict";
import { createApiClient } from "@folioma/api-client";
import { createQuoteService, quoteKey, QUOTE_TTL_MS } from "@folioma/market-data";
import { dailyValue, enrichStock } from "@folioma/core";
import type { MarketStorage, StockQuote } from "@folioma/shared-types";

const now = Date.parse("2026-09-18T22:00:00Z");
const start = "2026-09-18T00:00:00.000Z";
const quote: StockQuote = {
  name: "Test", symbol: "TEST", currency: "EUR", status: "fresh",
  fetchedAt: new Date(now).toISOString(), quotedAt: "2026-09-18T20:00:00Z",
  today: { current: 100, open: 95, high: 105, low: 94, volume: 100 },
  previousClose: 95, change: { value: 5, percent: 5 / 95 * 100 }, ticks: [],
};
const history = { d: { QuoteTab: [{ d: 2609171319, c: 95 }, { d: 2609181319, c: 100 }] } };
const page = '<title>TEST Cours Action T</title><span class="c-faceplate__price-currency"> EUR</span>';
const chart = (current = 100) => ({ d: [{ c: current, var: current - 95, o: 95, h: 105, l: 94, v: 100, qt: [{ d: 2609181319, c: current }] }] });
const client = () => createApiClient({ baseUrl: "https://folioma.test/api", deviceLabel: "test", storage: { get: async () => null, set: async () => {}, clear: async () => {} } });

test("optional sector network failures and malformed responses cannot invalidate received quotes", async (t) => {
  const api = client();
  let respond: () => Promise<Response> = async () => { throw new Error("network interrupted"); };
  t.mock.method(globalThis, "fetch", () => respond());
  const received = { ...quote, daily: { dayStartAt: start, status: "available" as const, referencePrice: 95, referenceAt: "2026-09-17T20:00:00Z", value: 5, percent: 5 / 95 * 100 } };
  for (const scenario of ["network", "json", "missing", "null", "array", "invalid entries"]) {
    respond = async () => {
      if (scenario === "network") throw new Error("network interrupted");
      if (scenario === "json") return new Response("not json");
      return Response.json(scenario === "missing" ? {} : { sectors: scenario === "null" ? null : scenario === "array" ? [] : { FR0000120073: 42 } });
    };
    const sectors = await api.getSectors(["FR0000120073"]);
    assert.deepEqual(sectors, {}, scenario);
    const stock = enrichStock({ id: "s", code: "TEST", shares: 10, costBasis: 80 }, received, sectors.FR0000120073 ?? undefined);
    assert.equal(dailyValue(stock, start), 5);
  }
  respond = async () => Response.json({ sectors: { FR0000120073: "Industrie", US0000000000: null } });
  assert.deepEqual(await api.getSectors(["FR0000120073"]), { FR0000120073: "Industrie", US0000000000: null });
});

test("a stalled sector request is aborted without holding up valid quotes indefinitely", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let aborted = false;
  t.mock.method(globalThis, "fetch", (_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => { aborted = true; reject(new Error("aborted")); }, { once: true });
  }));
  const pending = client().getSectors(["FR0000120073"]);
  t.mock.timers.tick(5_000);
  assert.deepEqual(await pending, {});
  assert.equal(aborted, true);
});

test("public-share enrichment retains valid quotes when sector storage is unavailable", async (t) => {
  process.env.JWT_SECRET = "refresh-test-secret";
  process.env.BILLING_ENABLED = "true"; process.env.STRIPE_SECRET_KEY = "test";
  process.env.STRIPE_WEBHOOK_SECRET = "test";
  const { db } = await import("../apps/backend/src/db/index.js");
  const { quotesService, ratesStore } = await import("../apps/backend/src/services/market-data.service.js");
  const { fetchAndEnrichStocks } = await import("../apps/backend/src/services/enrichment.service.js");
  t.mock.method(db, "select", () => { throw new Error("sector storage unavailable"); });
  t.mock.method(quotesService, "fetchQuotes", async () => [{ ...quote,
    info: { symbol: "TEST", isin: "FR0000120073", exchange: "Paris", eligibility: [], provider: "", issuer: "", sector: "", index: "", type: "stock" },
    daily: { dayStartAt: start, status: "available", referencePrice: 95, referenceAt: "2026-09-17T20:00:00Z", value: 5, percent: 5 / 95 * 100 },
  }]);
  t.mock.method(ratesStore, "refresh", async () => ({ rates: { EUR: 1 }, status: "fresh" }));
  const result = await fetchAndEnrichStocks([{ id: "s", portfolioId: 1, code: "TEST", shares: 10, costBasis: 80, costBasisCurrency: "EUR", assetType: "stock" }], start);
  assert.equal(result[0].totalValue, 1000);
  assert.equal(dailyValue(result[0], start), 5);
});

test("stock references are not held behind unrelated current-quote requests", async () => {
  const data = new Map<string, unknown>([[quoteKey("TEST"), quote]]);
  const storage: MarketStorage = { get: async (key) => data.get(key), set: async (key, value) => { data.set(key, value); } };
  let release!: () => void, ready!: () => void, active = 0;
  const blocked = new Promise<void>((resolve) => { release = resolve; });
  const occupied = new Promise<void>((resolve) => { ready = resolve; });
  const service = createQuoteService({ now: () => now, storage, referenceTimeoutMs: 50, fetch: async (input) => {
    const url = String(input);
    if (url.includes("GetTicksEOD")) return Response.json(history);
    if (++active === 3) ready();
    await blocked;
    return url.includes("UpdateCharts") ? Response.json(chart()) : new Response(page);
  } });
  const others = service.fetchQuotes(["OTHER0", "OTHER1", "OTHER2"].map(code => ({ code })), start);
  try {
    await occupied;
    const result = await service.getQuote({ code: "TEST" }, start);
    assert.equal(result?.daily?.value, 5);
  } finally { release(); await others; }
});

test("a verified reference is usable while its cache write is still pending", async () => {
  let release!: () => void;
  const blocked = new Promise<void>((resolve) => { release = resolve; });
  const data = new Map<string, unknown>([[quoteKey("TEST"), quote]]);
  const storage: MarketStorage = {
    get: async (key) => data.get(key),
    set: async (key, value) => { if (key.startsWith("daily-reference:")) await blocked; data.set(key, value); },
  };
  const service = createQuoteService({ now: () => now, storage, referenceTimeoutMs: 50, fetch: async () => Response.json(history) });
  try {
    const result = await service.getQuote({ code: "TEST" }, start);
    assert.equal(result?.today.current, 100);
    assert.equal(result?.daily?.value, 5);
    assert.equal((await service.getQuote({ code: "TEST" }, start))?.daily?.value, 5);
  } finally { release(); }
});

test("repeated price refreshes reuse the same verified midnight reference during a history outage", async () => {
  let time = now, current = 100, historyRequests = 0;
  const service = createQuoteService({ now: () => time, fetch: async (input) => {
    const url = String(input);
    if (url.includes("GetTicksEOD")) { assert.equal(++historyRequests, 1); return Response.json(history); }
    return url.includes("UpdateCharts") ? Response.json(chart(current)) : new Response(page);
  } });
  for (const price of [100, 101, 99, 103]) {
    current = price;
    const result = await service.getQuote({ code: "TEST" }, start);
    assert.equal(result?.daily?.referencePrice, 95);
    assert.equal(result?.daily?.value, price - 95);
    time += QUOTE_TTL_MS + 1;
  }
});
