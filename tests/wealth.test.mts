import test from "node:test";
import assert from "node:assert/strict";
import { buildWealthSummary, convertCurrency, createWealthStore, enrichStock, parseWealthAmount, squarify, squarifyValues, validateManualAsset, wealthScopeLabel } from "@folioma/core";
import type { WealthSource } from "@folioma/core";
import type { CurrencyState, ManualAsset, ManualAssetInput, StockQuote, UserStock, WealthData } from "@folioma/shared-types";
import { createPortfolioManager } from "@folioma/portfolio-manager";
import type { StorageAdapter } from "@folioma/portfolio-manager";

const currency = (displayCurrency = "EUR", rates = { EUR: 1, USD: 2 }): CurrencyState => ({
  displayCurrency, status: "fresh", convert: (value, from) => convertCurrency(value, from, displayCurrency, rates), fmt: String, fmtChange: String,
});
const input: ManualAssetInput = { name: "Livret A", kind: "livret_a", value: 10000, currency: "EUR" };
const asset: ManualAsset = { ...input, id: "asset-a", updatedAt: "2026-09-17T12:00:00.000Z" };
const holding = (id: string): UserStock => ({ id, code: "SAME", shares: 2, costBasis: 1 });
const quote = { name: "Placement", currency: "USD", today: { current: 100 }, change: { percent: 0, value: 0 }, info: { type: "stock" }, status: "fresh", fetchedAt: asset.updatedAt } as StockQuote;

test("wealth counts every portfolio holding, converts once and includes each manual asset once", () => {
  const first = holding("first"), second = holding("second");
  const data: WealthData = { portfolios: [{ id: "1", name: "PEA", stocks: [first] }, { id: "2", name: "CTO", stocks: [second] }],
    manualAssets: [asset, { ...asset, id: "cash", kind: "cash", name: "Compte USD", value: 200, currency: "USD" }, { ...asset, id: "house", kind: "property", value: 200000 }] };
  const enriched = [first, second].map(stock => enrichStock(stock, quote));
  const summary = buildWealthSummary(data, enriched, currency());
  assert.equal(summary.totalValue, 210300);
  assert.equal(summary.positions.length, 5);
  assert.equal(summary.partial, false);
  assert.equal(summary.positions.filter(position => position.source.type === "holding").length, 2);
  assert.ok(Math.abs(summary.groups.reduce((sum, group) => sum + group.weight, 0) - 1) < 1e-10);
  assert.equal(summary.groups.find(group => group.category === "cash")?.value, 100);
  assert.equal(buildWealthSummary(data, enriched, currency("USD")).totalValue, 420600);
});

test("wealth supports savings-only, empty, zero and completely unavailable states", () => {
  assert.equal(buildWealthSummary({ portfolios: [], manualAssets: [asset] }, [], currency()).totalValue, 10000);
  const empty = buildWealthSummary({ portfolios: [], manualAssets: [] }, [], currency());
  assert.equal(empty.totalValue, 0); assert.equal(empty.partial, false); assert.deepEqual(empty.groups, []);
  const zero = buildWealthSummary({ portfolios: [], manualAssets: [{ ...asset, value: 0 }] }, [], currency());
  assert.equal(zero.totalValue, 0); assert.equal(zero.positions[0].weight, null); assert.deepEqual(zero.groups, []);
  const missing = buildWealthSummary({ portfolios: [{ id: "1", name: "PEA", stocks: [holding("unquoted")] }], manualAssets: [] }, [], currency());
  assert.equal(missing.totalValue, null); assert.equal(missing.partial, true); assert.equal(missing.positions.length, 1);
});

test("wealth retains missing data and stale notices without silently pricing assets at zero", () => {
  const stock = holding("s");
  const data: WealthData = { portfolios: [{ id: "1", name: "CTO", stocks: [stock, holding("missing")] }], manualAssets: [asset, { ...asset, id: "yen", currency: "JPY" }] };
  const summary = buildWealthSummary(data, [enrichStock(stock, { ...quote, status: "stale" })], { ...currency(), status: "stale" });
  assert.equal(summary.totalValue, 10100);
  assert.equal(summary.partial, true);
  assert.equal(summary.positions.filter(position => position.value === null).length, 2);
  assert.equal(summary.notices.length, 3);
  assert.equal(summary.positions.find(position => position.source.type === "holding" && position.source.stock.id === "s")?.quoteStatus, "stale");
});

test("French amounts, validation and zero balances", () => {
  for (const text of ["10 000,25", "10\u202f000,25", "10000.25"]) assert.equal(parseWealthAmount(text), 10000.25);
  for (const text of ["", "-1", "1,2,3", "NaN", "Infinity", "1e3", "12 euros"]) assert.ok(Number.isNaN(parseWealthAmount(text)));
  assert.equal(parseWealthAmount("0"), 0);
  assert.equal(validateManualAsset({ ...input, value: 0 }), null);
  for (const value of [-1, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) assert.ok(validateManualAsset({ ...input, value }));
  assert.ok(validateManualAsset({ ...input, name: "  " }));
  assert.ok(validateManualAsset({ ...input, currency: "GBX" }));
});

test("generic treemap retains stock layout and conserves areas for wealth", () => {
  const stocks = [enrichStock(holding("a"), quote), enrichStock(holding("b"), quote)];
  const items = stocks.map((stock, index) => ({ value: index + 1, stock }));
  const old = squarify(items, 0, 0, 500, 300);
  const generic = squarifyValues(items.map(item => ({ value: item.value, data: item.stock })), 0, 0, 500, 300);
  assert.deepEqual(generic.map(({ data, ...rect }) => ({ ...rect, stock: data })), old);
  for (let index = 0; index < old.length; index++) assert.ok(Math.abs(old[index].w * old[index].h - 500 * 300 * (index + 1) / 3) < 1e-6);
  assert.deepEqual(squarifyValues([{ value: 0, data: "zero" }, { value: NaN, data: "missing" }], 0, 0, 100, 100), []);
  assert.deepEqual(squarifyValues([{ value: 1, data: "a" }], 0, 0, 0, 100), []);
});

function memoryStorage(): StorageAdapter {
  const data = new Map<string, unknown>();
  return { get: async <T>(key: string) => structuredClone(data.get(key)) as T | undefined, set: async (key, value) => { data.set(key, structuredClone(value)); }, remove: async keys => { for (const key of keys) data.delete(key); } };
}
test("local assets persist independently from portfolios and complete sync includes every portfolio", async () => {
  const storage = memoryStorage();
  const manager = createPortfolioManager(storage);
  await manager.migrateIfNeeded();
  const first = (await manager.getPortfolioMeta()).activeId;
  await manager.addStock("SAME", 1, 1);
  const second = await manager.createPortfolio("Second");
  await manager.addStock("SAME", 2, 1);
  const [a, b] = await Promise.all([manager.addManualAsset(input), manager.addManualAsset({ ...input, name: "Second livret", value: 0 })]);
  const backup = await manager.getSyncCollection(async id => ({ id }));
  assert.equal(backup.portfolios.length, 2); assert.equal(backup.manualAssets.length, 2);
  assert.deepEqual(backup.portfolios.map(portfolio => portfolio.stocks[0].shares), [1, 2]);
  assert.equal(backup.portfolios.filter(portfolio => portfolio.isActive)[0].name, "Second");
  assert.equal(Object.keys(backup.history).length, 2);
  await manager.updateManualAsset(a.id, { ...input, value: 12000 });
  await manager.deletePortfolio(second.id);
  const reopened = createPortfolioManager(storage);
  assert.equal((await reopened.getWealth()).manualAssets.find(asset => asset.id === a.id)?.value, 12000);
  assert.equal((await reopened.getWealth()).portfolios[0].id, first);
  await reopened.removeManualAsset(b.id);
  assert.equal((await reopened.getManualAssets()).length, 1);
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}
function source(overrides: Partial<WealthSource> = {}): WealthSource {
  return { getWealth: async () => ({ portfolios: [], manualAssets: [asset] }), fetchQuotes: async () => [],
    addManualAsset: async input => ({ ...asset, ...input }), updateManualAsset: async (id, input) => ({ ...asset, ...input, id }), removeManualAsset: async () => {}, ...overrides };
}
test("wealth only values the selected portfolio with manual assets, including after edits", async () => {
  const own = holding("own"), other = { ...holding("other"), shares: 20 };
  const data: WealthData = { portfolios: [
    { id: "mine", name: "Mon portefeuille", stocks: [own] },
    { id: "family", name: "CTO Maman", stocks: [other, holding("unavailable")] },
  ], manualAssets: [asset] };
  const requested: string[][] = [];
  const remote = source({ getWealth: async () => data, fetchQuotes: async stocks => {
    requested.push(stocks.map(stock => stock.id));
    return stocks.map(stock => stock.id === "unavailable" ? null : quote);
  } });
  const mine = createWealthStore(remote, "mine");
  await mine.load();
  await mine.save(input, asset.id);
  assert.deepEqual(requested, [["own"], ["own"]]);
  const state = mine.getSnapshot();
  const summary = buildWealthSummary(state.data!, state.enriched, currency());
  assert.equal(summary.totalValue, 10100);
  assert.equal(summary.partial, false);
  assert.equal(summary.positions.length, 2);
  assert.deepEqual(state.data?.portfolios.map(portfolio => portfolio.id), ["mine"]);
  assert.equal(wealthScopeLabel(state.data), "Portefeuille « Mon portefeuille » et actifs manuels");

  mine.clear();
  const family = createWealthStore(remote, "family");
  await family.load();
  const next = family.getSnapshot();
  const nextSummary = buildWealthSummary(next.data!, next.enriched, currency());
  assert.equal(nextSummary.totalValue, 11000);
  assert.equal(nextSummary.partial, true);
  assert.equal(nextSummary.positions.length, 3);
  assert.equal(nextSummary.positions.filter(position => position.source.type === "manual").length, 1);
  assert.equal(mine.getSnapshot().data, null);
});
test("an absent or deleted portfolio never falls back to including all portfolios", async () => {
  let quoteRequests = 0;
  const remote = source({ getWealth: async () => ({
    portfolios: [{ id: "other", name: "Autre portefeuille", stocks: [holding("stock")] }], manualAssets: [asset],
  }), fetchQuotes: async () => { quoteRequests++; return [quote]; } });
  for (const id of [null, "deleted"]) {
    const store = createWealthStore(remote, id);
    await store.load();
    const state = store.getSnapshot();
    assert.deepEqual(state.data?.portfolios, []);
    assert.equal(buildWealthSummary(state.data!, state.enriched, currency()).totalValue, 10000);
    assert.equal(wealthScopeLabel(state.data), "Actifs manuels uniquement");
  }
  assert.equal(quoteRequests, 0);
});
test("wealth store ignores superseded loads and clears in-flight account data", async () => {
  const pending = deferred<WealthData>(); let calls = 0;
  const store = createWealthStore(source({ getWealth: () => ++calls === 1 ? pending.promise : Promise.resolve({ portfolios: [], manualAssets: [] }) }), null);
  const first = store.load(); await store.load();
  pending.resolve({ portfolios: [], manualAssets: [asset] }); await first;
  assert.deepEqual(store.getSnapshot().data?.manualAssets, []);
  const delayed = deferred<WealthData>();
  const second = createWealthStore(source({ getWealth: () => delayed.promise }), null);
  const loading = second.load(); second.clear(); delayed.resolve({ portfolios: [], manualAssets: [asset] }); await loading;
  assert.equal(second.getSnapshot().data, null); assert.equal(second.getSnapshot().loading, false);
});
test("a completed mutation from a previous session cannot refill cleared wealth state", async () => {
  const pending = deferred<ManualAsset>();
  const store = createWealthStore(source({ addManualAsset: () => pending.promise }), null);
  const saving = store.save(input); store.clear(); pending.resolve(asset); await saving;
  assert.equal(store.getSnapshot().data, null);
});
test("wealth store refreshes mutations, rejects invalid values and recovers after fetch failures", async () => {
  let loads = 0, writes = 0;
  const store = createWealthStore(source({ getWealth: async () => { loads++; return { portfolios: [], manualAssets: [asset] }; }, addManualAsset: async input => { writes++; return { ...asset, ...input }; } }), null);
  await assert.rejects(store.save({ ...input, value: -1 })); assert.equal(writes, 0);
  await store.save(input); await store.save(input, asset.id); await store.remove(asset.id);
  assert.equal(loads, 3);
  let fail = true;
  const retry = createWealthStore(source({ getWealth: async () => { if (fail) throw new Error("Indisponible"); return { portfolios: [], manualAssets: [] }; } }), null);
  await retry.load(); assert.equal(retry.getSnapshot().data, null); assert.equal(retry.getSnapshot().error, "Indisponible");
  fail = false; await retry.load(); assert.equal(retry.getSnapshot().error, null);
});
