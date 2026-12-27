import test from "node:test";
import assert from "node:assert/strict";
import { enrichStock, revalueStock, convertCurrency, holdingProfit, computePortfolioSummary, buildEurSnapshot, quoteWarnings, squarify } from "@folioma/core";
import { parseQuotePage } from "@folioma/market-data";
import { parsePortfolioCsv, parsePortfolioPdfText } from "@folioma/bank-sync";
import { createPortfolioManager } from "@folioma/portfolio-manager";
import { createHistoryManager } from "@folioma/history-manager";
import type { StockQuote, UserStock } from "@folioma/shared-types";

const rates = { EUR: 1, USD: 1.15, GBP: 0.85 };
const sony: UserStock = { id: "sony", code: "US8356993076", shares: 50, costBasis: 23.419, costBasisCurrency: "USD" };
const quote: StockQuote = { name: "SONY", symbol: "SONY", currency: "USD", today: { current: 23.815, open: 23, low: 23, high: 24, volume: 100 }, previousClose: 23.7, change: { value: 0.115, percent: 0.485 }, ticks: [], status: "fresh", fetchedAt: "2026-09-17T12:00:00.000Z" };
const close = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);

test("Sony PRU 23.419 USD, price 23.815 USD, 50 shares: 19.80 USD and 1.6909347%", () => {
  const stock = enrichStock(sony, quote, undefined, rates);
  close(stock.totalCost, 1170.95);
  close(stock.totalValue, 1190.75);
  close(stock.gainLossPercent, 1.6909347111319868);
  for (const currency of ["USD", "EUR", "GBP"]) {
    const convert = (value: number, from: string) => convertCurrency(value, from, currency, rates);
    close(holdingProfit(stock, convert), convert(19.8, "USD"));
    close(computePortfolioSummary([stock], "gainloss", convert).changePct, stock.gainLossPercent);
  }
  assert.equal(sony.costBasis, 23.419);
});

test("EUR purchase costs stay EUR; changing rates revalues but does not change native USD return", () => {
  const usd = enrichStock(sony, quote, undefined, rates);
  close(revalueStock(usd, { ...rates, USD: 1.3 }).gainLossPercent, usd.gainLossPercent);
  const euro = enrichStock({ ...sony, costBasisCurrency: "EUR" }, quote, undefined, rates);
  close(euro.gainLossPercent, (23.815 / 1.15 / 23.419 - 1) * 100);
  close(enrichStock({ ...sony, costBasisCurrency: undefined }, quote, undefined, rates).gainLossPercent, euro.gainLossPercent);
});

test("explicit USD on LSE wins; only explicitly GBX prices are divided by 100", () => {
  const html = (currency: string) => `<title>GOLD/ISHARES PHY Cours Action IGLN</title><span class="c-faceplate__price-currency"> ${currency}</span>{"fv_code_isin":"IE00B4ND3602_IGLN","fv_bourse_label":"LSE","page_cat3":"stock"}`;
  const goldQuote = { ...quote, ...parseQuotePage(html("USD"), "1uIGLN.L"), today: { ...quote.today, current: 84.52 } };
  const gold = enrichStock({ ...sony, shares: 1, costBasis: 80 }, goldQuote, undefined, rates);
  assert.equal(gold.currency, "USD");
  assert.equal(gold.currentPrice, 84.52);
  close(gold.totalValueEur, 84.52 / 1.15);
  const pence = enrichStock({ ...sony, shares: 10, costBasis: 1, costBasisCurrency: "GBP" }, { ...goldQuote, currency: "GBX", today: { ...quote.today, current: 120 } }, undefined, rates);
  assert.equal(pence.currency, "GBP");
  close(pence.currentPrice, 1.2);
  close(pence.gainLossPercent, 20);
  close(convertCurrency(100, "GBX", "GBP", rates), 1);
  close(convertCurrency(1, "GBP", "GBX", rates), 100);
  assert.throws(() => parseQuotePage("<title>GOLD</title>", "1uIGLN.L"), /currency/);
});

test("zero PRU, crypto, unknown FX and equal-currency conversion", () => {
  assert.equal(enrichStock({ ...sony, costBasis: 0 }, quote, undefined, rates).gainLossPercent, 0);
  const crypto = enrichStock({ ...sony, assetType: "crypto", costBasis: 10, costBasisCurrency: "EUR" }, { ...quote, currency: "EUR", today: { ...quote.today, current: 11 } }, undefined, rates);
  close(crypto.gainLossPercent, 10);
  assert.ok(Number.isNaN(convertCurrency(1, "XYZ", "EUR", rates)));
  assert.ok(Number.isNaN(convertCurrency(1, "USD", "EUR", { USD: 0 })));
  assert.equal(convertCurrency(2, "USD", "USD", {}), 2);
  const noFx = enrichStock(sony, quote);
  close(noFx.gainLossPercent, 1.6909347111319868);
  assert.ok(Number.isNaN(noFx.totalValueEur));
  assert.ok(quoteWarnings([sony], [noFx]).includes("Valorisation partielle"));
});

test("mixed currencies get equal treemap areas for equal EUR values", () => {
  const usd = enrichStock({ ...sony, shares: 1 }, { ...quote, today: { ...quote.today, current: 115 } }, undefined, rates);
  const eur = enrichStock({ ...sony, id: "eur", shares: 1, costBasisCurrency: "EUR" }, { ...quote, currency: "EUR", today: { ...quote.today, current: 100 } }, undefined, rates);
  const rects = squarify([usd, eur].map((stock) => ({ stock, value: stock.totalValueEur })), 0, 0, 400, 200);
  close(rects[0].w * rects[0].h, rects[1].w * rects[1].h);
});

test("future snapshots use EUR and version 2; failed refreshes never become fresh history", () => {
  const stock = enrichStock(sony, quote, undefined, rates);
  const snapshot = buildEurSnapshot([stock], rates);
  close(snapshot.stockSnapshots.sony.p, 23.815 / 1.15);
  close(snapshot.portfolioSnap.totalCost, 1170.95 / 1.15);
  close(snapshot.portfolioSnap.gainLossPercent, stock.gainLossPercent);
  assert.equal(snapshot.portfolioSnap.calculationVersion, 2);
  assert.throws(() => buildEurSnapshot([{ ...stock, quoteStatus: "stale" }], rates));
  assert.throws(() => buildEurSnapshot([stock], { EUR: 1 }));
});

test("CSV imports preserve price precision and explicit cost currency; ambiguous dollar signs need confirmation", () => {
  const csv = 'ISIN;Nom;Quantité;PRU;Devise\nUS8356993076;Sony;50;23,419;USD';
  const [holding] = parsePortfolioCsv(csv);
  assert.equal(holding.averageBuyIn, 23.419);
  assert.equal(holding.costBasisCurrency, "USD");
  assert.equal(parsePortfolioCsv(csv.replace(';USD', ';'))[0].costBasisCurrency, undefined);
  assert.equal(parsePortfolioCsv(csv.replace(';USD', ';$'))[0].costBasisCurrency, undefined);
  assert.equal(parsePortfolioCsv(csv.replace('PRU;Devise', 'PRU (EUR);Devise'))[0].costBasisCurrency, "EUR");
  const [quoted] = parsePortfolioCsv('ISIN,Nom,Quantité,PRU,Devise\nUS8356993076,"Sony, ADR",50,"23,419",USD');
  assert.equal(quoted.name, "Sony, ADR");
  assert.equal(quoted.averageBuyIn, 23.419);
  assert.equal(quoted.costBasisCurrency, "USD");
  assert.equal(parsePortfolioCsv(csv.replace('PRU;Devise', 'PRU (GBp);Devise'))[0].costBasisCurrency, "GBX");
  assert.equal(parsePortfolioCsv(csv.replace('23,419', '23,419 USD EUR'))[0].costBasisCurrency, undefined);
  assert.equal(parsePortfolioCsv(csv.replace(';Devise', ';Devise de cotation'))[0].costBasisCurrency, undefined);
});

test("PDF imports keep explicit currencies and leave missing/ambiguous currencies unconfirmed", () => {
  const row = '50 SONY (US8356993076) * 23,815 1 190,75 1,69 23,419 USD';
  const [holding] = parsePortfolioPdfText(row);
  assert.equal(holding.averageBuyIn, 23.419);
  assert.equal(holding.costBasisCurrency, "USD");
  assert.equal(parsePortfolioPdfText(row.replace(' USD', ''))[0].costBasisCurrency, undefined);
  assert.equal(parsePortfolioPdfText(row + ' EUR')[0].costBasisCurrency, undefined);
});

test("local holdings and history keep currency/precision/version through persistence", async () => {
  const data = new Map<string, unknown>();
  const storage = { get: async <T>(key: string) => structuredClone(data.get(key)) as T | undefined, set: async (key: string, value: unknown) => { data.set(key, structuredClone(value)); }, remove: async (keys: string[]) => { keys.forEach((key) => data.delete(key)); } };
  const manager = createPortfolioManager(storage);
  await manager.migrateIfNeeded();
  const stock = await manager.addStock(sony.code, 50, 23.419, "stock", "USD");
  await manager.updateStock(stock.id, { shares: 51, costBasisCurrency: undefined });
  const saved = (await manager.getPortfolio())[0];
  assert.equal(saved.costBasisCurrency, "USD");
  assert.equal(saved.costBasis, 23.419);
  const history = createHistoryManager(storage, async () => (await manager.getPortfolioMeta()).activeId);
  const snapshot = buildEurSnapshot([enrichStock(sony, quote, undefined, rates)], rates);
  await history.appendSnapshot("2026-09-17", snapshot.stockSnapshots, snapshot.portfolioSnap, snapshot.stockNames);
  assert.equal((await history.getHistory()).portfolio[0].calculationVersion, 2);
  await history.appendSnapshot("2026-09-17", { sony: { p: 23.815, v: 1190.75, g: 1.69 } }, { totalValue: 1190.75, totalCost: 1170.95, gainLossPercent: 1.69 }, { sony: "SONY" });
  assert.equal((await history.getHistory()).portfolio[0].calculationVersion, 2);
});

test("a local holding write stays in its original portfolio if the active portfolio changes during storage IO", async () => {
  const data = new Map<string, unknown>([["portfolioMeta", { activeId: "a", portfolios: [{ id: "a", name: "A" }, { id: "b", name: "B" }] }]]);
  let entered!: () => void, release!: () => void;
  const reading = new Promise<void>((resolve) => { entered = resolve; });
  const gate = new Promise<void>((resolve) => { release = resolve; });
  let block = true;
  const storage = {
    get: async <T,>(key: string) => { if (key === "portfolio:a" && block) { block = false; entered(); await gate; } return structuredClone(data.get(key)) as T | undefined; },
    set: async (key: string, value: unknown) => { data.set(key, structuredClone(value)); },
    remove: async () => {},
  };
  const manager = createPortfolioManager(storage);
  const writing = manager.addStock(sony.code, 50, 23.419, "stock", "USD");
  await reading;
  await manager.setActivePortfolio("b");
  release();
  await writing;
  assert.equal((await manager.getPortfolio("a"))[0].costBasisCurrency, "USD");
  assert.deepEqual(await manager.getPortfolio("b"), []);
});
