import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";
import { buildCompanyExposure, companyByIsharesSecurity, compositionIsins, createCompositionStore, ETF_SOURCES, filterCompanyExposures, formatExposurePercent, parseAmundiComposition, parseIsharesComposition } from "@folioma/core";
import { createApiClient } from "@folioma/api-client";
import type { CurrencyState, FundComposition } from "@folioma/shared-types";
import { amundiText, isharesCsv, exposureStocks as stocks, exposureHoldings as holdings, exposureCompositions as compositions } from "./fixtures/exposure.mts";

const currency: CurrencyState = { displayCurrency: "EUR", status: "fresh", convert: value => value, fmt: String, fmtChange: String };
const close = (value: number | null, expected: number) => assert.ok(value !== null && Math.abs(value - expected) < 1e-8, `${value} != ${expected}`);

test("exposure adds direct holdings and published ETF fractions without counting fund parents twice", () => {
  const summary = buildCompanyExposure(holdings, stocks, currency, compositions);
  const apple = summary.companies[0];
  assert.equal(apple.name, "Apple"); close(apple.value, 190); close(apple.directValue, 100); close(apple.fundValue, 90);
  close(summary.totalValue, 1600); close(apple.weight, 190 / 1600); assert.equal(apple.overlap, true);
  assert.equal(apple.contributions.length, 3); close(summary.analysedValue, 210); close(summary.unanalysedValue, 1390);
  close(summary.analysedValue + summary.unanalysedValue, 1600);
  assert.equal(summary.funds[1].status, "stale");
  assert.deepEqual(filterCompanyExposures(summary.companies, "", true).map(row => row.name), ["Apple"]);
  assert.deepEqual(filterCompanyExposures(summary.companies, "mÉta", false).map(row => row.name), ["Meta Platforms"]);
  assert.deepEqual(compositionIsins(stocks), ["FR0011871128", "FR001400U5Q4"]);
  assert.deepEqual(compositionIsins(stocks, "crypto"), []);
});

test("multiple lots and the same ETF on different listings preserve amounts without manufacturing overlaps", () => {
  const lots = [stocks[0], { ...stocks[0], id: "lot-2", code: "1rTDCAM" }];
  const summary = buildCompanyExposure(lots, lots, currency, [compositions[0]]);
  const apple = summary.companies[0]; close(apple.value, 100);
  assert.equal(apple.contributions.length, 1); assert.equal(apple.overlap, false);
  close(apple.contributions[0].fundWeight!, .05); assert.equal(summary.funds.length, 1);
});

test("published Alphabet classes combine at issuer level and retain one contribution per ETF", () => {
  const fund = parseAmundiComposition(amundiText, ETF_SOURCES[0]);
  const direct = { ...stocks[2], id: "goog", isin: "US02079K1079", code: "1uGOOG", name: "Alphabet C" };
  const positions = [stocks[0], direct];
  const alphabet = buildCompanyExposure(positions, positions, currency, [fund]).companies.find(row => row.id === "issuer:alphabet")!;
  close(alphabet.value, 139.1); assert.equal(alphabet.contributions.length, 2); close(alphabet.contributions[0].fundWeight!, .0391);
  assert.equal(alphabet.overlap, true);
});

test("missing valuations stay distinct from unsupported funds, unknown identities and non-equity assets", () => {
  const gold = { ...stocks[2], id: "gold", code: "IE00B4ND3602", isin: "IE00B4ND3602", assetCategory: "commodity" as const };
  const ambiguous = { ...stocks[2], id: "ambiguous", code: "OTHER", isin: undefined };
  const raw = [...holdings, gold, ambiguous, { ...holdings[2], id: "missing" }];
  const summary = buildCompanyExposure(raw, [...stocks, gold, ambiguous], currency, []);
  assert.equal(summary.unvaluedCount, 1); close(summary.totalValue, 1800); close(summary.unanalysedValue, 1600);
  assert.equal(summary.companies.length, 2, "same display name is not identity evidence");
  assert.equal(summary.companies.some(row => row.overlap), false);
  assert.equal(summary.funds.every(row => row.status === "unavailable"), true);
  const absent = buildCompanyExposure(holdings, [], currency, []); assert.equal(absent.totalValue, null); assert.equal(absent.unvaluedCount, 3);
  const empty = buildCompanyExposure([], [], currency, []); assert.equal(empty.totalValue, 0);
  const crypto = buildCompanyExposure(holdings, stocks, currency, compositions, "crypto"); assert.equal(crypto.companies.length, 0); assert.equal(crypto.totalValue, 0);
});

test("exposure uses converted market values, supports zero and does not use purchase costs", () => {
  const usd: CurrencyState = { ...currency, displayCurrency: "USD", convert: value => value * 2 };
  const summary = buildCompanyExposure(holdings, stocks.map(stock => ({ ...stock, costBasis: 1e9 })), usd, compositions);
  close(summary.companies[0].value, 380); close(summary.companies[0].weight, 190 / 1600);
  const zero = stocks.map(stock => ({ ...stock, totalValue: 0 }));
  assert.equal(buildCompanyExposure(holdings, zero, currency, compositions).companies.length, 0);
  const unavailable = { ...currency, convert: () => NaN };
  assert.equal(buildCompanyExposure(holdings, stocks, unavailable, compositions).unvaluedCount, 3);
  assert.equal(formatExposurePercent(.0172), "1,72 %");
  assert.equal(formatExposurePercent(190 / 1600), "11,88 %");
  assert.equal(formatExposurePercent(.00001), "< 0,01 %");
  assert.equal(formatExposurePercent(null), "—");
});

test("source publication date controls staleness even after a successful daily refresh", async () => {
  const { createEtfCompositionService } = await import("../apps/backend/src/services/etf-composition.service.ts");
  let now = Date.parse("2026-09-24T00:00:00Z");
  const service = createEtfCompositionService({ now: () => now, storage: { get: async () => undefined, set: async () => {} },
    fetch: async url => new Response(String(url).includes("ishares") ? isharesCsv : amundiText), readPdf: async bytes => new TextDecoder().decode(bytes) });
  assert.equal((await service.get(["IE00B4L5Y983"]))[0].status, "available", "seven full days are still within the daily limit");
  now++;
  assert.equal((await service.get(["IE00B4L5Y983"]))[0].status, "stale");
  now = Date.parse("2026-10-15T00:00:00Z");
  assert.equal((await service.get(["FR001400U5Q4"]))[0].status, "available");
  now++;
  assert.equal((await service.get(["FR001400U5Q4"]))[0].status, "stale");
});

test("a corrupt cache and an invalid or unavailable provider cannot masquerade as a valid composition", async () => {
  const { createEtfCompositionService } = await import("../apps/backend/src/services/etf-composition.service.ts");
  const cache = new Map<string, unknown>([["etf-composition:v1:FR001400U5Q4", { ...compositions[0], holdings: [{ ...compositions[0].holdings[0], weight: 10 }] }]]);
  const service = createEtfCompositionService({ now: () => Date.parse("2026-09-18T00:00:00Z"), storage: { get: async key => cache.get(key), set: async () => { assert.fail("Invalid source must not be cached"); } },
    fetch: async url => String(url).includes("ishares") ? new Response(isharesCsv.replace("17/Sept/2026", "17/Sept/2099")) : new Response("maintenance"), readPdf: async bytes => new TextDecoder().decode(bytes) });
  const result = await service.get(["FR001400U5Q4", "IE00B4L5Y983"]);
  assert.deepEqual(result.map(fund => [fund.status, fund.holdings.length]), [["unavailable", 0], ["unavailable", 0]]);
});

test("Amundi accepts only verified index sections, reporting dates and totals without renormalizing", () => {
  const fund = parseAmundiComposition(amundiText, ETF_SOURCES[0]);
  assert.equal(fund.asOf, "2026-08-31"); close(fund.holdings.reduce((sum, row) => sum + row.weight, 0), .0901);
  for (const text of [amundiText.replace("FR001400U5Q4", "FR0011871128"), amundiText.replace("100% MSCI WORLD", "MSCI WORLD ESG"), amundiText.replace("lignes de l'indice", "lignes du portefeuille"), amundiText.replace("Total9,01%", "Total99,01%"), amundiText.replace("31/08/2026", "31/02/2026"), amundiText.replace("APPLE INC5,10%", "APPLE INCNaN%")]) assert.throws(() => parseAmundiComposition(text, ETF_SOURCES[0]));
  const rounded = amundiText.replace("Total9,01%", "Total9,00%"); assert.equal(parseAmundiComposition(rounded, ETF_SOURCES[0]).holdings.length, 3);
  const prose = amundiText.replace("Code ISIN", "L’indice MSCI World (l’\"Indice de Référence\"), libellé en Euros.\nCode ISIN");
  assert.equal(parseAmundiComposition(prose, ETF_SOURCES[0]).holdings.length, 3);
  assert.equal(ETF_SOURCES.find(item => item.isin === "IE0002XZSHO1")?.source.basis, "index");
});

test("iShares CSV preserves full-fund weights, quoted names, qualified identities and excludes cash/derivatives", () => {
  const fund = parseIsharesComposition(isharesCsv, ETF_SOURCES[3]);
  assert.equal(fund.asOf, "2026-09-17"); assert.equal(fund.holdings.length, 4); close(fund.otherWeight, .001);
  assert.equal(fund.holdings[0].companyId, "issuer:apple"); assert.equal(fund.holdings[3].name, "Example, Limited");
  assert.equal(fund.holdings[3].identity, "unresolved");
  assert.equal(companyByIsharesSecurity("AAPL", "APPLE", "Tokyo Stock Exchange", "Japan"), undefined);
  assert.equal(companyByIsharesSecurity("AAPL", "Different company", "NASDAQ", "United States"), undefined);
  assert.throws(() => parseIsharesComposition(isharesCsv.replace("Equity,\"1’234.00\",5.44", "Equity,\"1’234.00\",-5.44"), ETF_SOURCES[3]));
  assert.throws(() => parseIsharesComposition(isharesCsv.replace("17/Sept/2026", "unknown"), ETF_SOURCES[3]));
});

test("composition store discards superseded, failed and logged-out requests", async () => {
  let complete!: (value: FundComposition[]) => void;
  const store = createCompositionStore(async () => new Promise(resolve => { complete = resolve; }));
  const pending = store.refresh(["FR001400U5Q4"]); const previous = complete;
  const replacement = store.refresh(["FR0011871128"]); complete([compositions[1]]); await replacement;
  previous([compositions[0]]); await pending; assert.equal(store.getSnapshot().compositions[0].isin, "FR0011871128");
  const logout = store.refresh(["FR001400U5Q4"]); store.reset(); complete(compositions); await logout;
  assert.equal(store.getSnapshot().status, "idle"); assert.deepEqual(store.getSnapshot().compositions, []);
  const failure = createCompositionStore(async () => { throw new Error("Indisponible"); });
  await failure.refresh(["FR001400U5Q4"]); assert.equal(failure.getSnapshot().status, "error");
});

process.env.JWT_SECRET = "exposure-test-secret";
process.env.BILLING_ENABLED = "true"; process.env.STRIPE_SECRET_KEY = "fixture";
process.env.STRIPE_WEBHOOK_SECRET = "fixture";

test("service coalesces World/index requests, caches successful sources, and retains dated data on failure", async () => {
  const { createEtfCompositionService } = await import("../apps/backend/src/services/etf-composition.service.ts");
  let now = Date.parse("2026-09-18T00:00:00Z"), calls = 0, fail = false;
  const cache = new Map<string, unknown>();
  const service = createEtfCompositionService({ now: () => now, storage: { get: async key => cache.get(key), set: async (key, value) => { cache.set(key, value); } },
    fetch: async () => { calls++; if (fail) return new Response("offline", { status: 503 }); return new Response(amundiText); }, readPdf: async bytes => new TextDecoder().decode(bytes) });
  const funds = await service.get(["FR001400U5Q4", "IE0002XZSHO1", "FR001400U5Q4", "FR0000000000"]);
  assert.equal(calls, 1); assert.equal(funds[0].status, "available"); assert.equal(funds[1].isin, "IE0002XZSHO1"); assert.equal(funds[1].source?.basis, "index"); assert.equal(funds[2].status, "unsupported");
  await service.get(["FR001400U5Q4"]); assert.equal(calls, 1);
  now += 86400001; fail = true;
  const stale = (await service.get(["FR001400U5Q4"]))[0]; assert.equal(stale.status, "stale"); assert.equal(stale.asOf, "2026-08-31"); assert.equal(stale.holdings.length, 3);
  await service.get(["FR001400U5Q4"]); assert.equal(calls, 3, "one retry then provider cooldown prevents a retry storm");
  cache.clear(); assert.equal((await service.get(["FR001400U5Q4"]))[0].status, "unavailable"); assert.equal(cache.size, 0);
});

test("API checks current Premium entitlement independently of JWT tier, validates batches and exposes the shared client", async () => {
  const { createEtfCompositionRoutes } = await import("../apps/backend/src/routes/etf-compositions.routes.ts");
  let paid = true; const requests: string[][] = [];
  const app = express(); app.use(express.json());
  app.use("/api/etf-compositions", createEtfCompositionRoutes({ get: async isins => { requests.push(isins); return compositions; } }, async id => id === "1" && paid));
  const server = app.listen(0, "127.0.0.1"); await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address(); assert.ok(address && typeof address === "object");
  const baseUrl = `http://127.0.0.1:${address.port}/api`, token = jwt.sign({ userId: "1", tier: "paid" }, process.env.JWT_SECRET!);
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const post = (body: unknown) => fetch(`${baseUrl}/etf-compositions`, { method: "POST", headers, body: JSON.stringify(body) });
  try {
    assert.equal((await fetch(`${baseUrl}/etf-compositions`, { method: "POST" })).status, 401);
    for (const body of [{ isins: ["https://invalid"] }, { isins: Array(51).fill("FR001400U5Q4") }, { isins: "FR001400U5Q4" }, { isins: [], url: "https://invalid" }]) assert.equal((await post(body)).status, 400);
    const client = createApiClient({ baseUrl, deviceLabel: "test", storage: { get: async () => ({ tokens: { accessToken: token, refreshToken: "fixture", expiresAt: Date.now() + 60000 }, user: { id: 1, email: "test@example.test", tier: "paid" } }), set: async () => {}, clear: async () => {} } });
    assert.deepEqual(await client.getEtfCompositions(["FR001400U5Q4"]), compositions);
    paid = false; assert.equal((await post({ isins: ["FR001400U5Q4"] })).status, 403);
    await assert.rejects(client.getEtfCompositions(["FR001400U5Q4"]), /Premium/); assert.equal(requests.length, 1);
    paid = true; const response = await post({ isins: ["fr001400u5q4"] }); assert.equal(response.status, 200); assert.match(response.headers.get("cache-control")!, /no-store/);
    assert.equal(requests.at(-1)?.[0], "FR001400U5Q4");
  } finally { await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
});
