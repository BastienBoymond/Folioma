import test from "node:test";
import assert from "node:assert/strict";
import { createQuoteService, withDaily } from "@folioma/market-data";
import { computePortfolioSummary, enrichStock, formatDailyPercent } from "@folioma/core";
import type { MarketStorage } from "@folioma/shared-types";

const now = Date.parse("2026-09-17T18:00:00Z");
const request = { code: "1uIGLN.L", assetType: "stock" };
const page = '<title>GOLD/ISHARES PHY Cours Action IGLN</title><span class="c-faceplate__price-currency"> USD</span>{"fv_code_isin":"IE00B4ND3602_IGLN","fv_bourse_label":"LSE","page_cat3":"stock"}';
const chart = { d: [{ c: 84.52125, var: 0.18125, o: 83.5925, h: 84.9975, l: 83.5025, v: 352310, qt: [{ d: 2609171054, c: 84.5275 }] }] };
// The live IGLN feed returns [] for five days but supplies a one-session series with qv/qd.
const session = () => ({ d: {
  SymbolId: "1uIGLN.L", Xperiod: "-1",
  qv: { d: 20712, o: 84.25, h: 84.5125, l: 83.8475, c: 84.34, v: 196045 },
  qd: { d: 20713, o: 83.5925, h: 84.9975, l: 83.5025, c: 84.52125, v: 352310 },
  QuoteTab: [{ d: 2609170540, o: 83.5925, c: 83.5875 }, { d: 2609171019, o: 84.3, c: 84.3 }, { d: 2609171020, o: 84.4, c: 84.4 }, { d: 2609171054, o: 84.5275, c: 84.5275 }],
} });
function provider(single: unknown = session(), histories: string[] = [], currentChart = chart): typeof fetch {
  return async input => {
    const url = new URL(String(input));
    if (url.pathname.includes("GetTicksEOD")) { histories.push(url.search); return Response.json(url.searchParams.get("length") === "1" ? single : []); }
    return url.pathname.includes("UpdateCharts") ? Response.json(currentChart) : new Response(page);
  };
}

test("Gold gets its true local-day gain from a dated previous close when five-day history is empty", async () => {
  const service = createQuoteService({ now: () => now, fetch: provider() });
  for (const start of ["2026-09-16T22:00:00.000Z", "2026-09-17T07:00:00.000Z"]) {
    const gold = await service.getQuote(request, start);
    assert.equal(gold?.daily?.status, "available");
    assert.equal(gold?.daily?.referencePrice, 84.34);
    assert.equal(gold?.daily?.referenceAt, null, "do not invent an exact time for a dated close");
    assert.equal(gold?.daily?.referenceSessionDate, "2026-09-16");
    assert.equal(formatDailyPercent(gold!.daily!.percent!), "+0.21%");
    const stock = enrichStock({ id: "gold", code: request.code, shares: 10, costBasis: 80, costBasisCurrency: "USD" }, gold!, undefined, { EUR: 1, USD: 2 });
    const summary = computePortfolioSummary([stock], "daily", value => value / 2, [stock], start);
    assert.ok(Math.abs(summary.changeValue - 0.90625) < 1e-10);
    assert.ok(Math.abs(summary.changePct - 0.18125 / 84.34 * 100) < 1e-10);
    assert.deepEqual(summary.dailyCoverage, { available: 1, total: 1 });
  }
});

test("Gold uses intraday prices when Tokyo midnight falls within its trading session", async () => {
  const start = "2026-09-17T15:00:00.000Z";
  const gold = await createQuoteService({ now: () => now, fetch: provider() }).getQuote(request, start);
  assert.equal(gold?.daily?.referencePrice, 84.3);
  assert.equal(gold?.daily?.referenceAt, start);
  assert.equal(gold?.daily?.referenceSessionDate, undefined);
  assert.ok(Math.abs(gold!.daily!.value! - 0.22125) < 1e-10);
});

test("Gold still resets to zero at midnight and on weekends without requesting history", async () => {
  for (const start of ["2026-09-17T18:15:00.000Z", "2026-09-17T22:00:00.000Z", "2026-09-20T07:00:00.000Z"]) {
    const histories: string[] = [];
    const gold = await createQuoteService({ now: () => Date.parse(start) + 3600000, fetch: provider(session(), histories) }).getQuote(request, start);
    assert.equal(gold?.daily?.value, 0);
    assert.equal(gold?.daily?.percent, 0);
    assert.equal(histories.length, 0);
    assert.equal(formatDailyPercent(gold!.change.percent), "+0.21%", "last-session data remains separate");
  }
});

test("a Monday session can use Friday's verified close after a weekend", async () => {
  const raw = session();
  raw.d.qv.d = 20714; // Friday 18 September.
  raw.d.qd.d = 20717; // Monday 21 September.
  raw.d.QuoteTab = raw.d.QuoteTab.map(row => ({ ...row, d: row.d + 40000 }));
  const mondayChart = structuredClone(chart);
  mondayChart.d[0].qt[0].d = 2609211054;
  const gold = await createQuoteService({ now: () => Date.parse("2026-09-21T18:00:00Z"), fetch: provider(raw, [], mondayChart) }).getQuote(request, "2026-09-21T07:00:00.000Z");
  assert.equal(gold?.daily?.status, "available");
  assert.equal(gold?.daily?.referenceSessionDate, "2026-09-18");
  assert.equal(formatDailyPercent(gold!.daily!.percent!), "+0.21%");
});

test("dated references survive cache reloads and remain specific to the viewer boundary", async () => {
  const data = new Map<string, unknown>();
  const storage: MarketStorage = { get: async key => structuredClone(data.get(key)), set: async (key, value) => { data.set(key, structuredClone(value)); } };
  const start = "2026-09-17T07:00:00.000Z";
  await createQuoteService({ now: () => now, storage, fetch: provider() }).getQuote(request, start);
  const histories: string[] = [];
  const restarted = createQuoteService({ now: () => now, storage, fetch: provider(session(), histories) });
  const gold = await restarted.getQuote(request, start);
  assert.equal(gold?.daily?.referenceSessionDate, "2026-09-16");
  assert.equal(histories.length, 0);
  const tokyo = await restarted.getQuote(request, "2026-09-17T15:00:00.000Z");
  assert.equal(tokyo?.daily?.referencePrice, 84.3);
  assert.equal(histories.length, 2);
});

test("inconsistent single-session metadata cannot masquerade as Gold's midnight reference", async () => {
  const cases = [
    (data: ReturnType<typeof session>) => { data.d.qv.c = 80; },
    (data: ReturnType<typeof session>) => { data.d.qv.d = 20713; },
    (data: ReturnType<typeof session>) => { data.d.qd.d = 20714; },
    (data: ReturnType<typeof session>) => { data.d.SymbolId = "OTHER"; },
    (data: ReturnType<typeof session>) => { data.d.QuoteTab[0].o = 84; },
    (data: ReturnType<typeof session>) => { data.d.QuoteTab[0].d = 2609180540; },
    (data: ReturnType<typeof session>) => { data.d.QuoteTab = []; },
  ];
  for (const mutate of cases) {
    const raw = session(); mutate(raw);
    const gold = await createQuoteService({ now: () => now, fetch: provider(raw) }).getQuote(request, "2026-09-17T07:00:00.000Z");
    assert.equal(gold?.today.current, 84.52125);
    assert.equal(gold?.daily?.status, "unavailable");
  }
  const otherSymbol = session(); otherSymbol.d.SymbolId = "OTHER";
  const wrongInterval = session(); wrongInterval.d.Xperiod = "-5";
  for (const raw of [otherSymbol, wrongInterval]) {
    const gold = await createQuoteService({ now: () => now, fetch: provider(raw) }).getQuote(request, "2026-09-17T15:00:00.000Z");
    assert.equal(gold?.daily?.status, "unavailable", "reject inconsistent intraday data too");
  }
  const gold = await createQuoteService({ now: () => now, fetch: provider() }).getQuote(request, "2026-09-17T07:00:00.000Z");
  // Kathmandu midnight during the preceding Paris date: a date alone cannot locate its close.
  assert.equal(withDaily(gold!, "2026-09-16T18:15:00.000Z", { price: 84.34, at: null, sessionDate: "2026-09-16" }).daily?.status, "unavailable");
});

test("dated reference cutoffs follow Paris daylight-saving transitions", async () => {
  const gold = await createQuoteService({ now: () => now, fetch: provider() }).getQuote(request, "2026-09-17T07:00:00.000Z");
  for (const [date, cutoff] of [["2026-03-29", "2026-03-29T22:00:00.000Z"], ["2026-10-25", "2026-10-25T23:00:00.000Z"]]) {
    const quote = { ...gold!, fetchedAt: new Date(Date.parse(cutoff) + 3600000).toISOString(), quotedAt: new Date(Date.parse(cutoff) + 60000).toISOString() };
    const reference = { price: 84.34, at: null, sessionDate: date };
    assert.equal(withDaily(quote, cutoff, reference).daily?.status, "available");
    assert.equal(withDaily(quote, new Date(Date.parse(cutoff) - 60000).toISOString(), reference).daily?.status, "unavailable");
  }
});
