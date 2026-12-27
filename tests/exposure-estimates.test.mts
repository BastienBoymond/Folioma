import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";
import { buildCompanyExposure, createCompositionStore, ETF_ESTIMATE_REFERENCES, ETF_SOURCES, exposureCoverageItems, exposureFundExplanation, parseIsharesComposition } from "@folioma/core";
import { createApiClient } from "@folioma/api-client";
import type { CompositionRequestOptions, CurrencyState, FundComposition } from "@folioma/shared-types";
import { amundiText, isharesCsv, exposureStocks as stocks, exposureCompositions } from "./fixtures/exposure.mts";

Object.assign(process.env, { JWT_SECRET: "exposure-estimates-fixture", BILLING_ENABLED: "true", STRIPE_SECRET_KEY: "fixture", STRIPE_WEBHOOK_SECRET: "fixture" });
const { createEtfCompositionService } = await import("../apps/backend/src/services/etf-composition.service.ts");
const currency: CurrencyState = { displayCurrency: "EUR", status: "fresh", convert: value => value, fmt: String, fmtChange: String };
const close = (value: number | null | undefined, expected: number) => assert.ok(value !== null && value !== undefined && Math.abs(value - expected) < 1e-8, `${value} != ${expected}`);
const fullCsv = isharesCsv.replace('5.44,1234', '94.70,1234').replace('Cash,20,0.10', 'Cash,20,0.30');

function fixture() {
  const cache = new Map<string, unknown>();
  const calls: string[] = [];
  let clock = Date.parse("2026-09-18T12:00:00Z"), offline = false;
  const service = createEtfCompositionService({
    now: () => clock, storage: { get: async key => cache.get(key), set: async (key, value) => { cache.set(key, value); } },
    readPdf: async bytes => new TextDecoder().decode(bytes),
    fetch: async url => {
      calls.push(String(url));
      if (offline && String(url).includes("ishares")) return new Response("offline", { status: 503 });
      if (String(url).includes("fileType=json")) return new Response("details offline", { status: 503 });
      return new Response(String(url).includes("ishares") ? fullCsv : amundiText);
    },
  });
  return { service, cache, calls, offline: () => { offline = true; }, nextDay: () => { clock += 86400001; } };
}

test("references broaden coverage without mixing weights, changing ETF identities or polluting published caches", async () => {
  const f = fixture();
  const mapped = Object.keys(ETF_ESTIMATE_REFERENCES);
  const estimated = await f.service.get([...mapped, "IE00B4L5Y983", "FR0000000000"], { includeEstimates: true });
  const references = [...new Set(Object.values(ETF_ESTIMATE_REFERENCES).map(reference => reference.referenceIsin))];
  assert.equal(f.calls.length, references.length * 3, "Each reference shares one CSV and two attempts for its unavailable details");
  for (const isin of mapped) {
    const composition = estimated.find(row => row.isin === isin)!;
    assert.deepEqual(composition.estimate, ETF_ESTIMATE_REFERENCES[isin]);
    close(composition.holdings.reduce((sum, row) => sum + row.weight, 0), .997);
    assert.equal(composition.asOf, "2026-09-17");
    assert.match(composition.source!.url, /ishares/);
  }
  assert.equal(estimated.find(row => row.isin === "IE00B4L5Y983")!.estimate, undefined);
  assert.equal(estimated.find(row => row.isin === "FR0000000000")!.status, "unsupported");
  assert.deepEqual([...f.cache.keys()].sort(), references.map(isin => `etf-composition:v3:${isin}`).sort());
  for (const value of f.cache.values()) assert.equal((value as FundComposition).estimate, undefined);
  const published = (await f.service.get(["FR001400U5Q4"]))[0];
  assert.equal(published.estimate, undefined); close(published.holdings[0].weight, .051);
  const positions = [stocks[0], { ...stocks[0], id: "wpea", code: "IE0002XZSHO1", isin: "IE0002XZSHO1", name: "WPEA" }, stocks[2]];
  const summary = buildCompanyExposure(positions, positions, currency, estimated);
  close(summary.coverage.estimatedValue, 1994); close(summary.coverage.publishedValue, 100); close(summary.coverage.otherValue, 6); close(summary.coverage.missingValue, 0);
  assert.equal(summary.coverage.missingValue, 0, "Floating point residue must not create a missing-data warning");
  close(summary.companies[0].estimatedValue, 1894);
  assert.equal(summary.companies[0].overlap, true);
  assert.deepEqual(summary.companies[0].contributions.map(item => item.investmentId).sort(), ["FR001400U5Q4", "IE0002XZSHO1", "US0378331005"]);
  assert.ok(summary.coverageWeight! > .99);
  assert.equal(exposureFundExplanation(summary.funds[0]).includes("Estimation à partir de"), true);
});

test("failed reference refresh retains dated estimates; absent references fall back to partial published data", async () => {
  const f = fixture();
  await f.service.get(["FR001400U5Q4"], { includeEstimates: true });
  f.offline(); f.nextDay();
  const cached = (await f.service.get(["FR001400U5Q4"], { includeEstimates: true }))[0];
  assert.equal(cached.status, "stale"); assert.ok(cached.estimate); assert.equal(cached.asOf, "2026-09-17");
  f.cache.clear();
  const partial = (await f.service.get(["FR001400U5Q4"], { includeEstimates: true }))[0];
  assert.equal(partial.status, "available"); assert.equal(partial.estimate, undefined); assert.equal(partial.estimateUnavailable, true);
  close(partial.holdings.reduce((sum, row) => sum + row.weight, 0), .0901);
  const summary = buildCompanyExposure([stocks[0]], [stocks[0]], currency, [partial]);
  close(summary.coverage.missingValue, 909.9); close(summary.coverage.estimatedValue, 0);
  assert.match(exposureFundExplanation(summary.funds[0]), /Estimation indisponible/);
  assert.equal(f.calls.filter(url => url.includes("fileType=csv")).length, 3, "Failed reference gets one retry then respects provider cooldown");
});

test("coverage distinguishes unclassified positions, non-company assets, partial data and missing valuations", () => {
  const composition: FundComposition = { ...exposureCompositions[0], otherWeight: .1, estimate: ETF_ESTIMATE_REFERENCES.FR001400U5Q4 };
  const gold = { ...stocks[2], id: "gold", code: "IE00B4ND3602", isin: "IE00B4ND3602", assetCategory: "commodity" as const };
  const crypto = { ...stocks[2], id: "crypto", code: "BTC", isin: undefined, assetType: "crypto" as const, assetCategory: "crypto" as const };
  const unknown = { ...stocks[2], id: "unknown", code: "UNKNOWN", isin: undefined, assetCategory: "unknown" as const };
  const unavailableLot = { ...stocks[0], id: "missing-lot" };
  const valued = [stocks[0], stocks[2], gold, crypto, unknown];
  const summary = buildCompanyExposure([...valued, unavailableLot], valued, currency, [composition]);
  close(summary.totalValue, 1400); close(summary.coverage.publishedValue, 100); close(summary.coverage.estimatedValue, 70);
  close(summary.coverage.otherValue, 300); close(summary.coverage.missingValue, 930);
  close(Object.values(summary.coverage).reduce((sum, value) => sum + value, 0), 1400);
  assert.equal(summary.unvaluedCount, 1); assert.equal(summary.funds[0].unvaluedCount, 1);
  close(summary.funds[0].totalValue, 1000); close(summary.funds[0].missingDataValue, 830);
  const twice = buildCompanyExposure(valued, valued, { ...currency, convert: value => value * 2 }, [composition]);
  close(twice.coverage.estimatedValue, 140); close(twice.companies[0].weight, summary.companies[0].weight!);
  const onlyCrypto = buildCompanyExposure(valued, valued, currency, [composition], "crypto");
  close(onlyCrypto.coverage.otherValue, 100); close(onlyCrypto.coverage.missingValue, 0);
  const empty = buildCompanyExposure([], [], currency, []); assert.equal(empty.coverageWeight, null);
  const unavailable = buildCompanyExposure([stocks[0]], [], currency, []);
  assert.equal(unavailable.totalValue, null); assert.equal(unavailable.coverageWeight, null);
  assert.ok(exposureCoverageItems(unavailable).every(item => item.weight === null && item.barWeight === 0));
});

test("duplicate lots retain the contribution calculation and rounded source weights remain unchanged", () => {
  const positions = [stocks[0], { ...stocks[0], id: "second-lot" }];
  const full = { ...parseIsharesComposition(fullCsv, ETF_SOURCES[3]), isin: stocks[0].code, estimate: ETF_ESTIMATE_REFERENCES.FR001400U5Q4 };
  const summary = buildCompanyExposure(positions, positions, currency, [full]);
  const contribution = summary.companies[0].contributions[0];
  close(contribution.investmentValue, 2000); close(contribution.investmentValue * contribution.fundWeight!, contribution.value);
  assert.equal(summary.companies[0].overlap, false); close(summary.funds[0].totalValue, 2000);
  const rounded = { ...full, holdings: [{ ...full.holdings[0], weight: 1.003 }], otherWeight: 0 };
  const result = buildCompanyExposure(positions, positions, currency, [rounded]);
  close(result.companies[0].weight, 1.003); close(result.coverage.estimatedValue, 2006); close(result.coverageWeight, 1);
  assert.match(result.notices.join(" "), /arrondies/); close(exposureCoverageItems(result).reduce((sum, item) => sum + item.barWeight, 0), 1);
});

test("API defaults to published data, validates opt-in and shared client propagates estimates and cancellation", async () => {
  const { createEtfCompositionRoutes } = await import("../apps/backend/src/routes/etf-compositions.routes.ts");
  const received: CompositionRequestOptions[] = [];
  const app = express(); app.use(express.json());
  app.use("/api/etf-compositions", createEtfCompositionRoutes({ get: async (_isins, options = {}) => { received.push(options); return exposureCompositions; } }, async () => true));
  const server = app.listen(0, "127.0.0.1"); await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address(); assert.ok(address && typeof address === "object");
  const baseUrl = `http://127.0.0.1:${address.port}/api`;
  const token = jwt.sign({ userId: "1", tier: "paid" }, process.env.JWT_SECRET!);
  const client = createApiClient({ baseUrl, deviceLabel: "test", storage: { get: async () => ({ tokens: { accessToken: token, refreshToken: "fixture", expiresAt: Date.now() + 60000 }, user: { id: 1, email: "test@example.test", tier: "paid" } }), set: async () => {}, clear: async () => {} } });
  try {
    await client.getEtfCompositions(["FR001400U5Q4"]);
    await client.getEtfCompositions(["FR001400U5Q4"], undefined, { includeEstimates: true });
    assert.deepEqual(received, [{ includeEstimates: false }, { includeEstimates: true }]);
    const invalid = await fetch(`${baseUrl}/etf-compositions`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ isins: ["FR001400U5Q4"], includeEstimates: "true" }) });
    assert.equal(invalid.status, 400);
    const cancelled = new AbortController(); cancelled.abort();
    await assert.rejects(client.getEtfCompositions(["FR001400U5Q4"], cancelled.signal, { includeEstimates: true }));
    assert.equal(received.length, 2);
    const store = createCompositionStore(client.getEtfCompositions, { includeEstimates: true });
    await store.refresh(["FR001400U5Q4"]); assert.equal(store.getSnapshot().status, "ready");
    assert.equal(received.at(-1)?.includeEstimates, true);
  } finally { await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
});
