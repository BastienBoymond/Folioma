import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import express from "express";
import jwt from "jsonwebtoken";
import { createInstrumentSearchService, parseInstrumentSearch } from "@folioma/market-data";
import { createApiClient } from "@folioma/api-client";
import { enrichStock, filterHoldings, parseHoldingAmount, revalueStock, validateHoldingInput } from "@folioma/core";
import type { HoldingInput, UserStock } from "@folioma/shared-types";

const html = await readFile(new URL("./fixtures/instrument-search.html", import.meta.url), "utf8");
test("search preserves exact listings, deduplicates tabs, decodes names and excludes unsupported products", () => {
  const results = parseInstrumentSearch(html);
  assert.deepEqual(results.map(r => r.code), ["1rPTTE", "TTE", "1rTWLD"]);
  assert.equal(results[0].exchange, "Euronext Paris");
  assert.equal(results[1].exchange, "NYSE");
  assert.equal(results[2].name, "Amundi World & Énergie");
  assert.deepEqual(parseInstrumentSearch('<div class="search__container">Aucun résultat</div>'), []);
  assert.throws(() => parseInstrumentSearch("<h1>Maintenance</h1>"), /Invalid/);
});

test("search coalesces requests, encodes ISIN queries and expires successful results", async () => {
  const calls: string[] = []; let now = 1000;
  const service = createInstrumentSearchService({ now: () => now, fetch: async input => { calls.push(String(input)); return new Response(html); } });
  const result = await Promise.all([service.search("FR0000120271", "stock"), service.search("FR0000120271", "stock")]);
  assert.deepEqual(result[0], result[1]); assert.equal(calls.length, 1);
  assert.equal(new URL(calls[0]).searchParams.get("query"), "FR0000120271");
  await service.search("FR0000120271", "stock"); assert.equal(calls.length, 1);
  now += 300001;
  await service.search("FR0000120271", "stock"); assert.equal(calls.length, 2);
  await service.search("A&B", "stock"); assert.equal(new URL(calls[2]).searchParams.get("query"), "A&B");
});

test("provider failure is not cached as empty search and respects provider cooldown", async () => {
  let now = 0, calls = 0;
  const service = createInstrumentSearchService({ now: () => now, fetch: async () => { calls++; return calls === 1 ? new Response("limited", { status: 429, headers: { "Retry-After": "60" } }) : new Response(html); } });
  await assert.rejects(service.search("Total", "stock"));
  await assert.rejects(service.search("Total", "stock")); assert.equal(calls, 1);
  now = 61000;
  assert.equal((await service.search("Total", "stock")).length, 3);
});

test("crypto name and ticker searches include only active USDT markets", async () => {
  let calls = 0;
  const service = createInstrumentSearchService({ fetch: async input => {
    calls++;
    return Response.json(String(input).includes("exchangeInfo") ? { symbols: [
      { baseAsset: "BTC", quoteAsset: "USDT", status: "TRADING" }, { baseAsset: "BCH", quoteAsset: "USDT", status: "TRADING" },
      { baseAsset: "OLD", quoteAsset: "USDT", status: "BREAK" }, { baseAsset: "BTCONLY", quoteAsset: "BTC", status: "TRADING" },
    ] } : { data: [
      { assetCode: "BTC", assetName: "Bitcoin" }, { assetCode: "BCH", assetName: "Bitcoin Cash" }, { assetCode: "OLD", assetName: "Bitcoin Old" }, null,
    ] });
  } });
  assert.deepEqual((await service.search("bitcoin", "crypto")).map(r => r.code), ["BTC", "BCH"]);
  assert.equal((await service.search("btc", "crypto"))[0].name, "Bitcoin");
  assert.deepEqual(await service.search("old", "crypto"), []);
  assert.equal(calls, 2, "catalogues are reused for different queries");
});

test("optional crypto names can fail without disabling ticker search or hiding name-search failure", async () => {
  const service = createInstrumentSearchService({ fetch: async input => String(input).includes("exchangeInfo")
    ? Response.json({ symbols: [{ baseAsset: "BTC", quoteAsset: "USDT", status: "TRADING" }] })
    : new Response("Unavailable", { status: 403 }) });
  assert.equal((await service.search("BTC", "crypto"))[0].code, "BTC");
  await assert.rejects(service.search("Bitcoin", "crypto"), /unavailable/);
});

test("holding validation keeps fractional quantities and precise PRU, rejecting partial/nonfinite inputs", () => {
  const input: HoldingInput = { code: "1rPTTE", shares: parseHoldingAmount("0,025"), costBasis: parseHoldingAmount("23,41912345"), costBasisCurrency: "USD", assetType: "stock" };
  assert.equal(input.shares, 0.025); assert.equal(input.costBasis, 23.41912345); assert.deepEqual(validateHoldingInput(input), {});
  for (const value of ["", "-1", "1abc", "1,2,3", "Infinity", "1e999"]) assert.ok(validateHoldingInput({ ...input, shares: parseHoldingAmount(value) }).shares);
  assert.equal(parseHoldingAmount(String(0.00000001)), 0.00000001);
  assert.equal(parseHoldingAmount(",5"), 0.5);
  assert.ok(validateHoldingInput({ ...input, shares: 0 }).shares);
  assert.deepEqual(validateHoldingInput({ ...input, costBasis: 0 }), {});
  assert.ok(validateHoldingInput({ ...input, costBasis: Infinity }).costBasis);
  assert.ok(validateHoldingInput({ ...input, costBasisCurrency: "invalid" }).costBasisCurrency);
  const stocks: UserStock[] = [{ id: "missing", code: "FR0000120271", shares: 1, costBasis: 0 }, { id: "crypto", code: "BTC", assetType: "crypto", shares: 1, costBasis: 0 }];
  assert.deepEqual(filterHoldings(stocks, [], "", "all"), stocks);
  assert.equal(filterHoldings(stocks, [], "FR000", "stock")[0].id, "missing");
});

test("authenticated instrument API validates queries, distinguishes failure/empty, and is exposed by the client", async () => {
  process.env.JWT_SECRET = "instrument-test-secret";
  process.env.BILLING_ENABLED = "true"; process.env.STRIPE_SECRET_KEY = "fixture"; process.env.STRIPE_WEBHOOK_SECRET = "fixture";
  const { createInstrumentsRoutes } = await import("../apps/backend/src/routes/instruments.routes.ts");
  const calls: string[] = [];
  const app = express();
  app.use("/api/instruments", createInstrumentsRoutes({ search: async (query, type) => {
    calls.push(`${type}:${query}`);
    if (query === "fail") throw new Error("offline");
    return query === "none" ? [] : parseInstrumentSearch(html);
  } }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address(); assert.ok(address && typeof address === "object");
  const baseUrl = `http://127.0.0.1:${address.port}/api`;
  const token = jwt.sign({ userId: "1", email: "test@example.test", tier: "free" }, process.env.JWT_SECRET);
  const headers = { Authorization: `Bearer ${token}` };
  try {
    assert.equal((await fetch(`${baseUrl}/instruments/search?query=Total&assetType=stock`)).status, 401);
    for (const query of ["query=x&assetType=stock", "query=Total&assetType=invalid", "query=Total", `query=${"x".repeat(101)}&assetType=stock`, "query=a&query=b&assetType=stock"]) assert.equal((await fetch(`${baseUrl}/instruments/search?${query}`, { headers })).status, 400);
    assert.equal(calls.length, 0);
    assert.equal((await fetch(`${baseUrl}/instruments/search?query=fail&assetType=stock`, { headers })).status, 503);
    assert.deepEqual(await fetch(`${baseUrl}/instruments/search?query=none&assetType=stock`, { headers }).then(r => r.json()), { results: [] });
    const client = createApiClient({ baseUrl, deviceLabel: "test", storage: { get: async () => ({ tokens: { accessToken: token, refreshToken: "test", expiresAt: Date.now() + 60000 }, user: { id: 1, email: "test@example.test", tier: "free" } }), set: async () => {}, clear: async () => {} } });
    assert.deepEqual(await client.searchInstruments("Total & Co", "stock"), parseInstrumentSearch(html));
    assert.equal(calls.at(-1), "stock:Total & Co");
    await assert.rejects(client.searchInstruments("fail", "stock"), /indisponible/);
  } finally { await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
});

test("a saved quantity or PRU uses the retained quote without keeping the old valuation", () => {
  const holding: UserStock = { id: "one", code: "1rPTTE", shares: 2, costBasis: 30, costBasisCurrency: "USD" };
  const quote = enrichStock(holding, { name: "TOTALENERGIES", symbol: "1rPTTE", currency: "EUR", today: { current: 50, open: 49, high: 51, low: 48, volume: 1 }, previousClose: 49, change: { value: 1, percent: 2 }, ticks: [], status: "stale", fetchedAt: "2026-09-17T00:00:00.000Z" });
  const updated = revalueStock(quote, { EUR: 1, USD: 2 }, { ...holding, shares: 3, costBasis: 40 });
  assert.equal(updated.totalValue, 150); assert.equal(updated.totalCost, 120); assert.equal(updated.totalCostEur, 60);
  assert.equal(updated.quoteFetchedAt, quote.quoteFetchedAt); assert.equal(updated.quoteStatus, "stale");
});
