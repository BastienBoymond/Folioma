import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { ETF_CATALOG, ETF_SOURCES, ETF_ESTIMATE_REFERENCES, parseSpdrComposition, parseEtfFee, parseAmundiComposition, buildCompanyExposure, exposureReading, exposureFundExplanation, analyseFees, analysisSelection, simulateNewEtf, compositionIsins, contributionDraft, contributionPreview } from "@folioma/core";
import { analysisContext, analysisFees, analysisCompositions } from "./fixtures/premium-analysis.mts";
import { CONTRIBUTION_DEMO } from "@folioma/core";
Object.assign(process.env, { JWT_SECRET: "analysis-clarity-test", BILLING_ENABLED: "true", STRIPE_SECRET_KEY: "fixture", STRIPE_WEBHOOK_SECRET: "fixture" });
const spdr = ETF_SOURCES.find(item => item.isin === "IE00BFY0GT14")!;
const rows = [
  ["Fund Name:", "State Street SPDR MSCI World UCITS ETF"], ["ISIN:", spdr.isin], ["Holdings As Of:", "27-Nov-2026"], [],
  ["ISIN", "Security Name", "Percent of Fund", "Trade Country Name", "Sector Classification"],
  ["US0378331005", "Apple Inc.", "6.101709", "United States", "Information Technology"],
  ["US5949181045", "Microsoft Corporation", "4.026227", "United States", "Information Technology"],
  ["Unassigned", "Future", "-", "United States", "Unassigned"],
  ["Marketing communication"],
];

test("SPDR uses precise published weights and ISINs, preserving the unknown residual", () => {
  const parsed = parseSpdrComposition(rows, spdr);
  assert.equal(parsed.asOf, "2026-11-27"); assert.equal(parsed.holdings.length, 2);
  assert.equal(parsed.holdings[0].companyId, "issuer:apple"); assert.equal(parsed.holdings[0].identity, "verified");
  assert.ok(Math.abs(parsed.holdings[0].weight - .06101709) < 1e-12); assert.equal(parsed.otherWeight, 0);
  assert.throws(() => parseSpdrComposition(rows.map(row => row[0] === "ISIN:" ? ["ISIN:", "IE00B4L5Y983"] : row), spdr));
  assert.throws(() => parseSpdrComposition(rows.map(row => row[0] === "Holdings As Of:" ? [row[0], "31-Feb-2026"] : row), spdr));
  assert.throws(() => parseSpdrComposition(rows.map(row => row[0] === "US0378331005" ? [row[0], row[1], "-2", row[3], row[4]] : row), spdr));
  assert.throws(() => parseSpdrComposition(rows.map(row => row[0] === "US0378331005" ? ["INVALID", ...row.slice(1)] : row), spdr));
});

test("all four reported ETFs have fee sources; hedged and leveraged funds cannot be compared as ordinary World funds", () => {
  const world = ETF_CATALOG.filter(entry => entry.benchmark === "MSCI World").map(entry => entry.isin);
  for (const isin of ["IE00BFY0GT14", "FR0011869312", "FR0014003N93", "FR0014010HV4"]) assert.ok(ETF_CATALOG.find(entry => entry.isin === isin));
  assert.ok(world.includes("IE00BFY0GT14")); assert.ok(!world.includes("FR0014003N93")); assert.ok(!world.includes("FR0014010HV4"));
  assert.match(ETF_ESTIMATE_REFERENCES.FR0014003N93.note!, /couverture de change/);
  assert.equal(ETF_ESTIMATE_REFERENCES.FR0011869312, undefined); assert.equal(ETF_ESTIMATE_REFERENCES.FR0014010HV4, undefined);
  const entry = ETF_CATALOG.find(entry => entry.isin === spdr.isin)!;
  assert.equal(parseEtfFee(`ISIN ${spdr.isin} TER 0,12% TER 0.12%`, entry).rate, .0012);
  assert.throws(() => parseEtfFee(`ISIN ${spdr.isin} TER 0,12% TER 0.15%`, entry));
  const asian = ETF_SOURCES.find(entry => entry.isin === "FR0011869312")!;
  const document = `31/10/2026\nFR0011869312\nIndice de référence\n100% MSCI AC ASIA PACIFIC EX JAPAN\nPrincipales lignes de l’indice (source : Amundi)\nTAIWAN SEMICONDUCTOR MANUFAC15,57%\nSAMSUNG ELECTRONICS6,92%\nTotal22,49%`;
  assert.equal(parseAmundiComposition(document, asian).holdings.length, 2);
  assert.throws(() => parseAmundiComposition(document.replace("MSCI AC ASIA PACIFIC EX JAPAN", "MSCI EMERGING MARKETS"), asian));
});

test("partial fees and overlaps never imply a complete cost or diversification result", () => {
  const selection = analysisSelection(structuredClone(analysisContext), ["1"]);
  const partial = analyseFees(selection, analysisFees.slice(0, 1));
  assert.equal(partial.coveredCount, 1); assert.equal(partial.missing, 1); assert.ok(partial.missingValue > 0);
  assert.equal(simulateNewEtf(selection, analysisCompositions, "IE00B4L5Y983", "1000").result!.comparisonPartial, true);
  assert.equal(simulateNewEtf(selection, analysisCompositions, "FR0014010HV4", "1000").result, null);
  const summary = buildCompanyExposure(selection.holdings, selection.stocks, selection.currency, analysisCompositions);
  assert.equal(exposureReading(summary).incomplete, true);
  assert.equal(exposureReading({ ...summary, coverage: { ...summary.coverage, missingValue: 0, otherValue: 500 } }).incomplete, false);
  assert.equal(exposureReading({ ...summary, unvaluedCount: 1 }).incomplete, true);
});

test("known ETF identities override incorrect asset metadata and leverage remains visibly unexplained", async () => {
  const context = structuredClone(analysisContext);
  const position = context.portfolios[0];
  position.holdings = [{ ...position.holdings[0], code: "FR0014010HV4" }];
  position.quotes = [{ ...position.quotes[0]!, info: { ...position.quotes[0]!.info, isin: "FR0014010HV4", sector: "Technology" } }];
  const selection = analysisSelection(context, ["1"]);
  assert.deepEqual(compositionIsins(selection.stocks), ["FR0014010HV4"]);
  assert.equal(selection.allocation.positions[0].category, "fund");
  const { createEtfCompositionService } = await import("../apps/backend/src/services/etf-composition.service.ts");
  const service = createEtfCompositionService({ storage: { get: async () => undefined, set: async () => {} }, fetch: async () => assert.fail("No conventional composition should be downloaded for leveraged funds") });
  const comps = await service.get(["FR0014010HV4"], { includeEstimates: true });
  assert.equal(comps[0].limitation, "leveraged");
  const summary = buildCompanyExposure(selection.holdings, selection.stocks, selection.currency, comps);
  assert.equal(summary.companies.length, 0); assert.equal(summary.coverage.missingValue, summary.totalValue);
  assert.match(exposureFundExplanation(summary.funds[0]), /levier ×2/);
});

test("a real SPDR workbook passes through the download, adapter and cache without inventing equity weights", async () => {
  const { createEtfCompositionService } = await import("../apps/backend/src/services/etf-composition.service.ts");
  const cache = new Map<string, unknown>(); let calls = 0;
  const bytes = await readFile(new URL("./fixtures/spdr-sample.xlsx", import.meta.url));
  const service = createEtfCompositionService({ storage: { get: async key => cache.get(key), set: async (key, value) => { cache.set(key, value); } },
    now: () => Date.parse("2026-11-30T10:00:00Z"), fetch: async () => { calls++; return new Response(bytes); } });
  const [parsed] = await service.get([spdr.isin]);
  assert.equal(parsed.status, "available"); assert.equal(parsed.holdings.length, 2);
  assert.ok(Math.abs(parsed.holdings[0].weight - .06101709) < 1e-12); assert.equal(parsed.source?.basis, "fund");
  await service.get([spdr.isin]); assert.equal(calls, 1);
});

test("transient issuer errors get only one retry, and rate limits are respected", async () => {
  const { fetchEtfDocument } = await import("../apps/backend/src/services/etf-download.ts");
  let calls = 0;
  const recovered = await fetchEtfDocument(async () => { calls++; return new Response("", { status: calls === 1 ? 500 : 200 }); }, "https://example.test/issuer", new AbortController().signal);
  assert.equal(recovered.status, 200); assert.equal(calls, 2);
  calls = 0;
  const limited = await fetchEtfDocument(async () => { calls++; return new Response("", { status: 429 }); }, "https://example.test/issuer", new AbortController().signal);
  assert.equal(limited.status, 429); assert.equal(calls, 1);
});

test("first use of the contribution planner explains the next step without presenting empty fields as failures", () => {
  const context = { ...CONTRIBUTION_DEMO, settings: null };
  const draft = contributionDraft(context);
  assert.equal(contributionPreview(context, draft).guidance, "Commencez par le montant de votre versement.");
  draft.budget = "300";
  assert.match(contributionPreview(context, draft).guidance!, /Reprendre la répartition actuelle/);
  assert.equal(contributionPreview(context, draft).result, null);
});
