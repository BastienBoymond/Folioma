import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createQuoteService, quoteKey, QUOTE_TTL_MS } from "@folioma/market-data";
import { computePortfolioSummary, enrichStock } from "@folioma/core";
import type { MarketStorage, StockQuote } from "@folioma/shared-types";

const start = "2026-09-17T07:00:00.000Z";
const now = Date.parse("2026-09-18T03:46:00Z");
const requests = ["BTC", "ETH", "SOL"].map(code => ({ code, assetType: "crypto" }));
let cacheTime = now;
beforeEach(t => {
  cacheTime += 3_600_001;
  t.mock.method(Date, "now", () => cacheTime);
});
const oldQuote = (code: string): StockQuote => ({
  name: code, symbol: `${code}USDT`, currency: "EUR", usdtPerEur: 2,
  status: "fresh", fetchedAt: new Date(now - QUOTE_TTL_MS - 1).toISOString(), quotedAt: new Date(now - QUOTE_TTL_MS - 2).toISOString(),
  today: { current: 100, open: 100, high: 101, low: 99, volume: 10 },
  previousClose: 100, change: { value: 0, percent: 0 }, ticks: [],
});
function marketResponse(url: URL): Response {
  if (url.searchParams.get("symbol") === "EURUSDT") return Response.json({ price: "2" });
  if (url.pathname.endsWith("24hr")) return Response.json({ lastPrice: "204", prevClosePrice: "200", closeTime: now - 1 });
  if (url.searchParams.get("interval") === "1m") return Response.json([[Date.parse(start) - 60000, "200", "200", "200", "200", "10", Date.parse(start) - 1]]);
  return Response.json([[0, "200", "210", "190", "204", "10"]]);
}

for (const cached of [false, true]) {
  test(`${cached ? "cached" : "new"} crypto quotes recover daily changes with the observed production clock offsets`, async () => {
    const offsets = new Map([["BTC", 505], ["ETH", 262], ["SOL", 477]]);
    const fetchedAt = new Date(now).toISOString();
    const saved = new Map<string, unknown>();
    if (cached) {
      for (const request of requests) {
        saved.set(quoteKey(request.code, request.assetType), {
          ...oldQuote(request.code), fetchedAt, quotedAt: new Date(now + offsets.get(request.code)!).toISOString(),
          today: { current: 102, open: 100, high: 103, low: 99, volume: 10 },
          daily: { dayStartAt: start, referencePrice: null, referenceAt: null, value: null, percent: null, status: "unavailable" },
        });
      }
    }
    const storage: MarketStorage = { get: async key => saved.get(key), set: async (key, value) => { saved.set(key, value); } };
    let priceRequests = 0, referenceRequests = 0;
    const service = createQuoteService({ now: () => now, storage, fetch: async input => {
      const url = new URL(String(input));
      if (url.hostname === "www.binance.com") return Response.json({ data: [] });
      if (url.pathname.endsWith("24hr")) {
        priceRequests++;
        const code = url.searchParams.get("symbol")!.replace(/USDT$/, "");
        const offset = offsets.get(code);
        assert.ok(typeof offset === "number");
        return Response.json({ lastPrice: "204", prevClosePrice: "200", closeTime: now + offset });
      }
      if (url.searchParams.get("interval") === "1m") referenceRequests++;
      return marketResponse(url);
    } });
    const result = await service.fetchQuotes(requests, start);
    assert.equal(priceRequests, cached ? 0 : 3);
    assert.equal(referenceRequests, 3);
    for (const [i, request] of requests.entries()) {
      const quote = result[i];
      assert.equal(quote?.status, "fresh");
      assert.equal(quote?.fetchedAt, fetchedAt);
      assert.equal(quote?.quotedAt, new Date(now + offsets.get(request.code)!).toISOString());
      assert.deepEqual(quote?.daily, {
        dayStartAt: start, referencePrice: 100, referenceAt: new Date(Date.parse(start) - 1).toISOString(),
        value: 2, percent: 2, status: "available",
      });
    }
    const holdings = requests.map((request, i) => enrichStock({ ...request, id: request.code, shares: 10, costBasis: 100, costBasisCurrency: "EUR" }, result[i]!));
    const summary = computePortfolioSummary(holdings, "daily", value => value, holdings, start);
    assert.equal(summary.totalValue, 3060);
    assert.equal(summary.changeValue, 60);
    assert.equal(summary.changePct, 2);
    assert.deepEqual(summary.dailyCoverage, { available: 3, total: 3 });
    assert.equal(computePortfolioSummary(holdings, "gainloss", value => value).changeValue, 60);
  });
}

test("a rejected category request cannot leave BTC fresh but ETH and SOL stale", async () => {
  for (const status of [403, 429]) {
    const saved = new Map<string, unknown>(requests.map(r => [quoteKey(r.code, r.assetType), oldQuote(r.code)]));
    const storage: MarketStorage = { get: async key => saved.get(key), set: async (key, value) => { saved.set(key, value); } };
    let categoryRequests = 0;
    const service = createQuoteService({ now: () => now, storage, fetch: async input => {
      const url = new URL(String(input));
      if (url.hostname === "www.binance.com") {
        categoryRequests++;
        return new Response("Category service unavailable", { status, headers: { "Retry-After": "60" } });
      }
      return marketResponse(url);
    } });
    const result = await service.fetchQuotes(requests, start);
    assert.deepEqual(result.map(q => q?.status), ["fresh", "fresh", "fresh"], `category HTTP ${status}`);
    assert.deepEqual(result.map(q => q?.daily?.value), [2, 2, 2]);
    assert.equal(categoryRequests, 1, "concurrent quotes share one optional category request");
    const holdings = requests.map((r, i) => enrichStock({ ...r, id: r.code, shares: 10, costBasis: 100, costBasisCurrency: "EUR" }, result[i]!));
    const summary = computePortfolioSummary(holdings, "daily", value => value, holdings, start);
    assert.equal(summary.totalValue, 3060);
    assert.equal(summary.changeValue, 60);
    assert.equal(summary.changePct, 2);
    assert.deepEqual(summary.dailyCoverage, { available: 3, total: 3 });
  }
});

test("slow categories never hold up crypto prices or their midnight references", async () => {
  let release!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  let categoryRequests = 0;
  const service = createQuoteService({ now: () => now, fetch: async input => {
    const url = new URL(String(input));
    if (url.hostname === "www.binance.com") {
      categoryRequests++;
      await blocked;
      return Response.json({ data: [] });
    }
    return marketResponse(url);
  } });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      service.fetchQuotes(requests, start),
      new Promise<never>((_resolve, reject) => { timer = setTimeout(() => reject(new Error("Optional categories held up valid prices")), 500); }),
    ]);
    assert.deepEqual(result.map(q => q?.daily?.value), [2, 2, 2]);
    assert.equal(categoryRequests, 1);
  } finally { clearTimeout(timer); release(); await new Promise(resolve => setImmediate(resolve)); }
});

test("malformed crypto categories cannot invalidate a valid current quote", async () => {
  const service = createQuoteService({ now: () => now, fetch: async input => {
    const url = new URL(String(input));
    if (url.hostname === "www.binance.com") return Response.json({ data: [
      { assetCode: "ETH", tags: null }, { assetCode: "SOL", tags: ["Layer1_Layer2"] }, null,
    ] });
    // Let category parsing complete before the prices arrive.
    await new Promise(resolve => setImmediate(resolve));
    return marketResponse(url);
  } });
  const result = await service.fetchQuotes(requests, start);
  assert.deepEqual(result.map(q => q?.daily?.value), [2, 2, 2]);
  assert.equal(result[1]?.info?.sector, "Crypto");
  assert.equal(result[2]?.info?.sector, "Layer 1");
});

test("category isolation does not disguise a genuine ETH quote outage", async () => {
  const saved = new Map<string, unknown>(requests.map(r => [quoteKey(r.code, r.assetType), oldQuote(r.code)]));
  const storage: MarketStorage = { get: async key => saved.get(key), set: async (key, value) => { saved.set(key, value); } };
  const service = createQuoteService({ now: () => now, storage, sleep: async () => {}, fetch: async input => {
    const url = new URL(String(input));
    if (url.hostname === "www.binance.com") return new Response("Forbidden", { status: 403 });
    if (url.searchParams.get("symbol") === "ETHUSDT" && url.pathname.endsWith("24hr")) return new Response("Unavailable", { status: 503 });
    return marketResponse(url);
  } });
  const result = await service.fetchQuotes(requests, start);
  assert.deepEqual(result.map(q => q?.status), ["fresh", "stale", "fresh"]);
  assert.deepEqual(result.map(q => q?.daily?.value), [2, null, 2]);
  assert.equal(result[1]?.today.current, 100, "retain ETH's last known value");
});
