import test from "node:test";
import assert from "node:assert/strict";
import { buildCompanyExposure, ETF_ESTIMATE_REFERENCES, ETF_SOURCES, isharesDetailsUrl, parseAmundiComposition, parseIsharesComposition } from "@folioma/core";
import type { CurrencyState, FundComposition } from "@folioma/shared-types";
import { detailedCsv, detailedJson, detailedRows } from "./fixtures/ishares-details.mts";
import { amundiText, exposureStocks as stocks } from "./fixtures/exposure.mts";

Object.assign(process.env, { JWT_SECRET: "exposure-details-fixture", BILLING_ENABLED: "true", STRIPE_SECRET_KEY: "fixture", STRIPE_WEBHOOK_SECRET: "fixture" });
const { createEtfCompositionService } = await import("../apps/backend/src/services/etf-composition.service.ts");
const world = ETF_SOURCES.find(source => source.isin === "IE00B4L5Y983")!;
const currency: CurrencyState = { displayCurrency: "EUR", status: "fresh", convert: value => value, fmt: String, fmtChange: String };
const close = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);

test("dated details retain tiny positions, exact published weights and security ISINs", () => {
  const csv = parseIsharesComposition(detailedCsv, world);
  const detailed = parseIsharesComposition(detailedCsv, world, detailedJson);
  assert.equal(detailed.asOf, "2026-11-26");
  assert.equal(detailed.holdings.length, 3);
  assert.deepEqual(detailed.holdings.map(row => row.companyId), ["isin:NL0010273215", "isin:JP3672400003", "issuer:apple"]);
  assert.ok(detailed.holdings.every(row => row.identity === "verified"));
  assert.equal(csv.holdings[1].weight, 0);
  close(detailed.holdings[1].weight, .0000497);
  close(detailed.holdings[0].weight, .0373129);
  close(detailed.otherWeight, .0056593);
  assert.match(detailed.source!.detailsUrl!, /fileType=json&asOfDate=20261126$/);
  assert.equal(csv.source!.detailsUrl, undefined);
  assert.ok(detailed.holdings.reduce((sum, row) => sum + row.weight, 0) < .1, "Partial data is never rescaled to 100%");
});

test("exact security identities combine non-US direct holdings and multiple funds without merging names", () => {
  const first = parseIsharesComposition(detailedCsv, world, detailedJson);
  const second = { ...first, isin: "IE00B4K48X80" };
  const positions = [
    { ...stocks[0], id: "world", isin: first.isin, code: first.isin },
    { ...stocks[0], id: "europe", isin: second.isin, code: second.isin },
    { ...stocks[2], id: "asml", isin: "NL0010273215", code: "ASML", name: "ASML" },
    { ...stocks[2], id: "unverified-name", isin: undefined, code: "OTHER", name: "ASML" },
  ];
  const summary = buildCompanyExposure(positions, positions, currency, [first, second]);
  const asml = summary.companies.find(row => row.id === "isin:NL0010273215")!;
  assert.equal(asml.identity, "verified");
  assert.equal(asml.overlap, true);
  assert.equal(asml.contributions.length, 3);
  close(asml.value, 100 + 2 * 1000 * .0373129);
  assert.ok(summary.companies.some(row => row.id === "position:unverified-name"));
  assert.ok(summary.companies.find(row => row.id === "isin:JP3672400003")!.value > 0);
});

test("Nasdaq's extra Type column and reordered detailed rows preserve their identities", () => {
  const csv = detailedCsv.replace("Name,Sector", "Name,Type,Sector").replace(/^(ASML,ASML HOLDING|7201,NISSAN MOTOR|AAPL,APPLE|EUR,EUR CASH|ESZ6,S&P500 EMINI DEC 26),/gm, "$1,SECURITY,");
  const rows = detailedRows.map(row => [row[0], row[1], "SECURITY", ...row.slice(2)]).reverse();
  const result = parseIsharesComposition(csv, world, JSON.stringify({ aaData: rows }));
  close(result.holdings[0].weight, .0373129);
  assert.equal(result.holdings[0].companyId, "isin:NL0010273215");
});

test("mismatched dates, listings, weights and malformed identifiers cannot enrich a CSV", () => {
  for (const [column, value] of [[0, "OTHER"], [4, { raw: 374.13 }], [5, { raw: 3.74 }], [7, { raw: 11 }], [8, "NL0010273216"], [10, "United States"], [11, "NASDAQ"], [12, "USD"]] as const) {
    const rows = structuredClone(detailedRows);
    rows[0][column] = value;
    assert.throws(() => parseIsharesComposition(detailedCsv, world, JSON.stringify({ aaData: rows })), `column ${column}`);
  }
  for (const rows of [detailedRows.slice(1), [...detailedRows, detailedRows[0]]]) assert.throws(() => parseIsharesComposition(detailedCsv, world, JSON.stringify({ aaData: rows })));
  assert.throws(() => parseIsharesComposition(detailedCsv, world, "<html>maintenance</html>"));
  assert.throws(() => parseIsharesComposition(detailedCsv, world, JSON.stringify({ aaData: [["wrong layout"]] })));
});

test("a published ISIN takes precedence over an alias and unknown ISINs stay separate", () => {
  const rows = structuredClone(detailedRows);
  rows[2][8] = "JP3672400003";
  const parsed = parseIsharesComposition(detailedCsv, world, JSON.stringify({ aaData: rows }));
  assert.equal(parsed.holdings[2].companyId, "isin:JP3672400003", "A ticker must not override an explicit security identifier");
});

function serviceFixture(legacy?: FundComposition) {
  const cache = new Map<string, unknown>(legacy ? [[`etf-composition:v1:${world.isin}`, legacy]] : []);
  const calls: string[] = [];
  const state = { unavailable: false, details: detailedJson };
  const service = createEtfCompositionService({
    now: () => Date.parse("2026-11-27T12:00:00Z"),
    storage: { get: async key => cache.get(key), set: async (key, value) => { cache.set(key, value); } },
    fetch: async url => {
      calls.push(String(url));
      if (state.unavailable) return new Response("offline", { status: 503 });
      return new Response(String(url).includes("fileType=json") ? state.details : detailedCsv);
    },
  });
  return { service, state, calls, cache };
}

test("service coalesces dated detail requests and keeps their provenance through estimates and cache", async () => {
  const f = serviceFixture();
  const [direct, estimates] = await Promise.all([
    f.service.get([world.isin]), f.service.get(["FR001400U5Q4", "IE0002XZSHO1"], { includeEstimates: true }),
  ]);
  assert.equal(f.calls.length, 2);
  assert.equal(f.calls[1], isharesDetailsUrl(world, "2026-11-26"));
  assert.equal(direct[0].holdings[0].companyId, "isin:NL0010273215");
  assert.equal(estimates[1].isin, "IE0002XZSHO1");
  assert.equal(estimates[1].source!.detailsUrl, direct[0].source!.detailsUrl);
  assert.deepEqual(estimates[1].estimate, ETF_ESTIMATE_REFERENCES.IE0002XZSHO1);
  const cached = await f.service.get([world.isin]);
  assert.equal(f.calls.length, 2);
  assert.equal(cached[0].source!.detailsUrl, direct[0].source!.detailsUrl);
  assert.equal((f.cache.get(`etf-composition:v3:${world.isin}`) as FundComposition).estimate, undefined);
});

test("inconsistent optional details fall back to the valid CSV without losing the composition", async () => {
  const f = serviceFixture();
  f.state.details = JSON.stringify({ aaData: detailedRows.slice(1) });
  const [composition] = await f.service.get([world.isin]);
  assert.equal(composition.status, "available");
  assert.equal(composition.source!.detailsUrl, undefined);
  assert.equal(composition.holdings[0].identity, "unresolved");
  close(composition.holdings[0].weight, .0373);
  await f.service.get([world.isin]);
  assert.equal(f.calls.length, 2, "Optional detail failures do not create a retry storm");
});

test("legacy cached compositions are refreshed immediately and survive an offline upgrade", async () => {
  const legacy = { ...parseIsharesComposition(detailedCsv, world), fetchedAt: "2026-11-27T11:59:00.000Z" };
  const online = serviceFixture(legacy);
  const [upgraded] = await online.service.get([world.isin]);
  assert.equal(online.calls.length, 2);
  assert.ok(upgraded.source!.detailsUrl);
  const offline = serviceFixture(legacy);
  offline.state.unavailable = true;
  const [retained] = await offline.service.get([world.isin]);
  assert.equal(retained.status, "stale");
  assert.equal(retained.asOf, legacy.asOf);
  assert.deepEqual(retained.holdings, legacy.holdings);
  await offline.service.get([world.isin]);
  assert.equal(offline.calls.length, 2);
});

test("Nasdaq estimates require the exact published benchmark and retain a real partial fallback", () => {
  const source = ETF_SOURCES.find(row => row.isin === "FR0011871110")!;
  const text = amundiText.replaceAll("FR001400U5Q4", source.isin).replace("100% MSCI WORLD", "100% NASDAQ 100 NOTIONAL NET TOTAL RETURN");
  const parsed = parseAmundiComposition(text, source);
  assert.equal(parsed.isin, source.isin);
  assert.equal(parsed.estimate, undefined);
  assert.throws(() => parseAmundiComposition(text.replace("NASDAQ 100 NOTIONAL NET TOTAL RETURN", "NASDAQ 100 ESG"), source));
  assert.equal(ETF_ESTIMATE_REFERENCES[source.isin].referenceIsin, "IE00B53SZB19");
});
