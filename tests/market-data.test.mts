import test from "node:test";
import assert from "node:assert/strict";
import { createQuoteService, createRemoteQuotes, createProviderHttp, createRateStore, quoteKey, QUOTE_TTL_MS, ProviderError } from "@folioma/market-data";
import type { ExchangeRates, MarketStorage, StockQuote } from "@folioma/shared-types";

const page = '<title>GOLD/ISHARES PHY Cours Action IGLN</title><span class="c-faceplate__price-currency"> USD</span>{"fv_code_isin":"IE00B4ND3602_IGLN","fv_bourse_label":"LSE","page_cat3":"stock"}';
const chart = JSON.stringify({ d: [{ c: 84.52, var: 0.18, o: 84, h: 85, l: 83, v: 100 }] });
const request = { code: "IE00B4ND3602", assetType: "stock" };
const freshQuote: StockQuote = { name: "Gold", symbol: "1uIGLN.L", currency: "USD", today: { current: 84.52, open: 84, high: 85, low: 83, volume: 100 }, previousClose: 84.34, change: { value: 0.18, percent: 0.213 }, ticks: [], status: "fresh", fetchedAt: new Date(1000000).toISOString() };
function memoryStorage() {
  const data = new Map<string, unknown>();
  const storage: MarketStorage = { get: async (key) => structuredClone(data.get(key)), set: async (key, value) => { data.set(key, structuredClone(value)); } };
  return { storage, data };
}
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

test("provider deduplicates requests and caches listing/metadata and the successful quote", async () => {
  const { storage } = memoryStorage();
  let now = 1000000;
  const calls: string[] = [];
  const fetcher: typeof fetch = async (input) => {
    const url = String(input); calls.push(url); await pause(2);
    return new Response(url.includes("recherche") ? '<a href="/cours/1uIGLN.L/">Gold</a>' : url.includes("UpdateCharts") ? chart : page);
  };
  const service = createQuoteService({ storage, fetch: fetcher, now: () => now });
  const [first, duplicate] = await Promise.all([service.getQuote(request), service.getQuote(request)]);
  assert.deepEqual(first, duplicate);
  assert.equal(calls.length, 3);
  assert.equal(first?.currency, "USD");
  assert.equal(first?.today.current, 84.52);
  await service.getQuote(request);
  assert.equal(calls.length, 3);
  now += QUOTE_TTL_MS + 1;
  await service.getQuote(request);
  assert.equal(calls.length, 4, "refresh reuses the listing and currency metadata");
  const restarted = createQuoteService({ storage, fetch: async () => { throw new Error("offline"); }, now: () => now });
  assert.equal((await restarted.getQuote(request))?.status, "fresh");
});

test("429 retains a persisted quote and original timestamp; cooldown stops subsequent provider requests", async () => {
  const { storage, data } = memoryStorage();
  data.set(quoteKey(request.code), freshQuote);
  let now = 1000000 + QUOTE_TTL_MS + 1;
  let calls = 0;
  const fetcher: typeof fetch = async () => { calls++; return new Response("limited", { status: 429, headers: { "Retry-After": "120" } }); };
  const service = createQuoteService({ storage, fetch: fetcher, now: () => now });
  const stale = await service.getQuote(request);
  assert.equal(stale?.status, "stale");
  assert.equal(stale?.fetchedAt, freshQuote.fetchedAt);
  assert.equal(stale?.today.current, 84.52);
  assert.equal(await service.getQuote({ code: "SONY" }), null);
  assert.equal(calls, 1);
  now += 120001;
  await service.getQuote(request);
  assert.equal(calls, 2);
  assert.equal((data.get(quoteKey(request.code)) as StockQuote).status, "fresh", "failure never replaces persisted success");
});

test("HTTP-date Retry-After, default cooldown and 403 are honored without retries", async () => {
  for (const status of [429, 403]) {
    let now = 1000000;
    let calls = 0;
    const http = createProviderHttp({ now: () => now, fetch: async () => { calls++; return new Response("", { status, headers: status === 429 ? { "Retry-After": new Date(now + 90000).toUTCString() } : {} }); } });
    await assert.rejects(http.text("https://example.test/"), ProviderError);
    now += 30000;
    await assert.rejects(http.text("https://example.test/"), /cooldown/);
    assert.equal(calls, 1);
    now += 90001;
    await assert.rejects(http.text("https://example.test/"), ProviderError);
    assert.equal(calls, 2);
  }
});

test("maximum three in-flight provider requests, including response body reads", async () => {
  let active = 0, maximum = 0;
  const http = createProviderHttp({ fetch: async () => {
    active++; maximum = Math.max(maximum, active);
    const response = new Response("ok");
    response.text = async () => { await pause(5); active--; return "ok"; };
    return response;
  } });
  assert.deepEqual(await Promise.all(Array.from({ length: 12 }, () => http.text("https://example.test"))), Array(12).fill("ok"));
  assert.equal(maximum, 3);
});

test("transient failures retry once; timeouts abort, release the queue, and return cached prices", async () => {
  let calls = 0;
  const http = createProviderHttp({ sleep: async () => {}, fetch: async () => ++calls === 1 ? new Response("", { status: 503 }) : new Response("ok") });
  assert.equal(await http.text("https://example.test"), "ok");
  assert.equal(calls, 2);
  calls = 0;
  const timeout = createProviderHttp({ timeoutMs: 5, sleep: async () => {}, fetch: async (_input, init) => {
    calls++;
    return new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(new Error("aborted")), { once: true }));
  } });
  await assert.rejects(timeout.text("https://example.test"), /aborted/);
  assert.equal(calls, 2);
  const results = await Promise.allSettled(Array.from({ length: 4 }, () => timeout.text("https://example.test")));
  assert.ok(results.every((result) => result.status === "rejected"));
});

test("malformed quotes never overwrite the last valid price", async () => {
  const { storage, data } = memoryStorage();
  data.set(quoteKey("1uIGLN.L"), freshQuote);
  const service = createQuoteService({ storage, now: () => 2000000, fetch: async (input) => new Response(String(input).includes("UpdateCharts") ? '{"d":[{"c":0,"var":0}]}' : page) });
  const result = await service.getQuote({ code: "1uIGLN.L" });
  assert.equal(result?.status, "stale");
  assert.equal(result?.today.current, 84.52);
  assert.deepEqual(data.get(quoteKey("1uIGLN.L")), freshQuote);
});

test("remote fallback retains input order and nulls and deduplicates concurrent batches", async () => {
  const { storage } = memoryStorage();
  let now = 1000000, calls = 0, offline = false;
  const remote = createRemoteQuotes(async (requests) => {
    calls++; await pause(1);
    if (offline) throw new Error("network unavailable");
    return requests.map((item) => item.code === "missing" ? null : freshQuote);
  }, storage, () => now);
  const wanted = [request, { code: "missing" }, request];
  const [first, second] = await Promise.all([remote(wanted), remote(wanted)]);
  assert.deepEqual(first, second);
  assert.equal(calls, 1);
  assert.equal(first[1], null);
  now += QUOTE_TTL_MS + 1; offline = true;
  const stale = await remote(wanted);
  assert.equal(stale[0]?.status, "stale");
  assert.equal(stale[1], null);
  assert.equal(stale[2]?.today.current, 84.52);
  const restarted = createRemoteQuotes(async () => { throw new Error("offline"); }, storage, () => now);
  assert.equal((await restarted([request]))[0]?.status, "stale");
});

test("exchange rates notify every subscriber, persist, coalesce refreshes and retain stale values", async () => {
  const { storage } = memoryStorage();
  let now = 1000000, calls = 0, fail = false;
  const load = async (): Promise<ExchangeRates> => {
    calls++; await pause(1);
    if (fail) throw new Error("offline");
    return { base: "EUR", rates: { EUR: 1, USD: 1.15 }, updatedAt: new Date(now).toISOString(), expiresAt: now + 100 };
  };
  const store = createRateStore(load, storage, () => now);
  let subscriberA = 0, subscriberB = 0;
  const unsubscribe = store.subscribe(() => subscriberA++);
  store.subscribe(() => subscriberB++);
  await Promise.all([store.refresh(), store.refresh()]);
  assert.equal(calls, 1); assert.equal(subscriberA, 1); assert.equal(subscriberB, 1);
  unsubscribe(); now += 101; fail = true;
  const stale = await store.refresh();
  assert.equal(stale.status, "stale"); assert.equal(stale.rates.USD, 1.15);
  assert.equal(subscriberA, 1); assert.equal(subscriberB, 2);
  const restarted = createRateStore(load, storage, () => now);
  assert.equal((await restarted.refresh()).status, "stale");
  const empty = createRateStore(async () => { throw new Error("offline"); });
  assert.equal((await empty.refresh()).status, "unavailable");
  assert.deepEqual(empty.getSnapshot().rates, { EUR: 1 });
});

test("invalid exchange rates do not replace persisted successful rates", async () => {
  const { storage, data } = memoryStorage();
  data.set("exchange-rates:v2", { base: "EUR", rates: { EUR: 1, USD: 1.15 }, updatedAt: new Date(1000000).toISOString(), expiresAt: 1 });
  const store = createRateStore(async () => ({ base: "EUR", rates: { EUR: 1, USD: 0 }, updatedAt: new Date().toISOString() }), storage);
  assert.equal((await store.refresh()).rates.USD, 1.15);
  assert.equal(store.getSnapshot().status, "stale");
});

test("overlapping remote requests share a quote request, and stale API responses remain stale after restart", async () => {
  const { storage } = memoryStorage();
  let calls = 0;
  const remote = createRemoteQuotes(async (requests) => {
    calls++; await pause(10);
    return requests.map(() => ({ ...freshQuote, status: "stale" }));
  }, storage, () => 1000001);
  const [batch, single] = await Promise.all([remote([request, { code: "another" }]), remote([request])]);
  assert.equal(calls, 1);
  assert.equal(batch[0]?.status, "stale");
  assert.deepEqual(batch[0], single[0]);
  const restarted = createRemoteQuotes(async () => { throw new Error("offline"); }, storage, () => 1000001);
  assert.equal((await restarted([request]))[0]?.status, "stale");
});

test("crypto transport uses the shared bounded provider and retains explicit EUR quotes", async () => {
  const service = createQuoteService({ fetch: async (input) => {
    const url = String(input);
    if (url.includes("EURUSDT")) return Response.json({ price: "1.15" });
    if (url.includes("24hr")) return Response.json({ lastPrice: "115", prevClosePrice: "114" });
    if (url.includes("klines")) return Response.json([[0, "110", "116", "109", "115", "100"]]);
    return Response.json({ data: [] });
  } });
  const crypto = await service.getQuote({ code: "BTC", assetType: "crypto" });
  assert.equal(crypto?.currency, "EUR");
  assert.equal(crypto?.status, "fresh");
  assert.ok(Math.abs(crypto!.today.current - 100) < 1e-9);
});

test("an already expired FX response remains stale and cannot be used for a fresh snapshot", async () => {
  const store = createRateStore(async () => ({ base: "EUR", rates: { EUR: 1, USD: 1.15 }, updatedAt: new Date(1000).toISOString(), expiresAt: 2000 }), undefined, () => 3000);
  assert.equal((await store.refresh()).status, "stale");
});
