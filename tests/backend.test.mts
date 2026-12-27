import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import pg from "pg";
import jwt from "jsonwebtoken";
import { createApiClient } from "@folioma/api-client";
import { enrichStock, buildEurSnapshot } from "@folioma/core";
import { quoteKey } from "@folioma/market-data";

const url = process.env.FOLIOMA_TEST_DATABASE_URL;
test("backend migration, API, sync and future snapshots (isolated PostgreSQL)", { skip: !url }, async (t) => {
  const target = new URL(url!);
  assert.ok(["127.0.0.1", "localhost"].includes(target.hostname) && target.pathname === "/folioma_test", "Only the disposable local folioma_test database is allowed");
  process.env.DATABASE_URL = url;
  process.env.JWT_SECRET = "folioma-isolated-test-secret";
  process.env.BILLING_ENABLED = "true"; process.env.STRIPE_SECRET_KEY = "sk_test_fixture";
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_fixture";
  const sql = new pg.Pool({ connectionString: url });
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, options) => {
    if (String(input).startsWith("http://127.0.0.1:")) return realFetch(input, options);
    return new Response("unavailable", { status: 429 });
  };
  let stop: (() => Promise<void>) | undefined;
  let closeDB: (() => Promise<void>) | undefined;
  try {
    await sql.query("TRUNCATE users, stock_prices, market_data_cache CASCADE");
    await sql.query("UPDATE application_id_counters SET last_id=0");
    await sql.query("INSERT INTO users(id,email,tier) VALUES (1,'owner@example.test','paid'), (2,'other@example.test','paid')");
    await sql.query("INSERT INTO portfolios(id,user_id,name,is_active) VALUES (1,1,'Main',true),(2,2,'Other',true)");
    await sql.query("INSERT INTO portfolio_stocks(id,portfolio_id,code,shares,cost_basis) VALUES ('sony',1,'US8356993076',50,23.419),('other-sony',2,'US8356993076',50,23.419)");
    await t.test("manual migration is repeatable and preserves legacy amounts without relabeling Sony", async () => {
      await sql.query("ALTER TABLE portfolio_stocks DROP COLUMN cost_basis_currency; ALTER TABLE stock_prices DROP COLUMN calculation_version; ALTER TABLE portfolio_stock_snapshots DROP COLUMN calculation_version; ALTER TABLE portfolio_snapshots DROP COLUMN calculation_version; DROP TABLE market_data_cache");
      await sql.query("DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='folioma_app') THEN CREATE ROLE folioma_app; END IF; END $$");
      const migration = await readFile(new URL("../apps/backend/drizzle/0015_purchase_currency_and_market_cache.sql", import.meta.url), "utf8");
      await sql.query(migration); await sql.query(migration);
      const rows = (await sql.query("SELECT cost_basis, shares, cost_basis_currency FROM portfolio_stocks ORDER BY id")).rows;
      assert.deepEqual(rows, Array(2).fill({ cost_basis: 23.419, shares: 50, cost_basis_currency: "EUR" }));
      assert.equal((await sql.query("SELECT has_table_privilege('folioma_app', 'market_data_cache', 'INSERT') AS allowed")).rows[0].allowed, true);
    });
    const database = await import("../apps/backend/src/db/index.ts"); closeDB = database.closeDB;
    const { createApp } = await import("../apps/backend/src/app.ts");
    const { marketStorage } = await import("../apps/backend/src/services/market-data.service.ts");
    const { appendSnapshotToDB, computeAllSnapshots } = await import("../apps/backend/src/services/snapshot.service.ts");
    const server = createApp().listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", resolve));
    stop = () => new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    const address = server.address(); assert.ok(address && typeof address === "object");
    const baseUrl = `http://127.0.0.1:${address.port}/api`;
    const token = jwt.sign({ userId: "1", email: "owner@example.test", tier: "paid" }, process.env.JWT_SECRET);
    const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
    const request = (path: string, body?: unknown, method = "POST") => fetch(baseUrl + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const client = createApiClient({ baseUrl, deviceLabel: "test", storage: { get: async () => ({ tokens: { accessToken: token, refreshToken: "test", expiresAt: Date.now() + 9999999 }, user: { id: 1, email: "owner@example.test", tier: "paid" } }), set: async () => {}, clear: async () => {} } });
    const rates = { EUR: 1, USD: 1.15, GBP: 0.85 };
    await marketStorage.set("exchange-rates:v2", { base: "EUR", rates, updatedAt: new Date().toISOString(), expiresAt: Date.now() + 3600000 });
    const quote = { name: "SONY", symbol: "SONY", currency: "USD", today: { current: 23.815, open: 23, high: 24, low: 23, volume: 1 }, previousClose: 23.7, change: { value: 0.115, percent: 0.485 }, ticks: [], status: "fresh" as const, fetchedAt: new Date().toISOString() };
    await marketStorage.set(quoteKey("US8356993076"), quote);
    await t.test("currency correction and share edits retain PRU precision and enforce ownership", async () => {
      await client.updateStock("1", "sony", { costBasisCurrency: "USD" });
      assert.deepEqual((await client.getStocks("1"))[0], { id: "sony", code: "US8356993076", shares: 50, costBasis: 23.419, costBasisCurrency: "USD", assetType: "stock" });
      assert.equal((await request("/portfolios/2/stocks/other-sony", { costBasisCurrency: "USD" }, "PATCH")).status, 404);
      assert.equal((await request("/portfolios/1/stocks/sony", { costBasis: 24 }, "PATCH")).status, 400);
      await client.updateStock("1", "sony", { shares: 49 });
      assert.equal((await client.getStocks("1"))[0].costBasisCurrency, "USD");
      // Restore fixture without creating a contribution; contribution calculation is tested separately.
      await sql.query("UPDATE portfolio_stocks SET shares=50 WHERE id='sony'");
      assert.equal((await sql.query("SELECT cost_basis_currency FROM portfolio_stocks WHERE id='other-sony'")).rows[0].cost_basis_currency, "EUR");
    });
    const holding = (await client.getStocks("1"))[0];
    const snapshot = buildEurSnapshot([enrichStock(holding, quote, undefined, rates)], rates);
    await t.test("tier and payload validation happen before replacement deletion", async () => {
      const freeToken = jwt.sign({ userId: "1", email: "owner@example.test", tier: "free" }, process.env.JWT_SECRET!);
      const result = await fetch(baseUrl + "/sync/upload", { method: "POST", headers: { ...headers, Authorization: `Bearer ${freeToken}` }, body: JSON.stringify({ portfolios: [{ name: "First", isActive: true, stocks: [] }, { name: "Second", isActive: false, stocks: [] }] }) });
      assert.equal(result.status, 403);
      const invalid = await request("/sync/upload", { portfolios: [{ name: "Main", isActive: true, stocks: [holding, holding] }] });
      assert.equal(invalid.status, 400);
      assert.equal((await client.getStocks("1"))[0].costBasisCurrency, "USD");
      const raw = (await sql.query("SELECT quote FROM quote_cache WHERE code=$1 ORDER BY date DESC LIMIT 1", [holding.code])).rows[0].quote;
      assert.equal(raw.currency, "USD");
      assert.equal(raw.today.current, 23.815);
    });
    await t.test("legacy sync preserves known USD and validates replacement before deleting anything", async () => {
      const legacy = { ...holding, costBasisCurrency: undefined };
      assert.equal((await request("/sync/upload", { portfolios: [{ name: "Main", isActive: true, stocks: [legacy] }] })).status, 200);
      assert.equal((await client.getStocks("3"))[0].costBasisCurrency, "USD");
      assert.equal((await request("/sync/upload", { portfolios: [{ name: "Main", isActive: true, stocks: [{ ...legacy, costBasis: 24 }] }] })).status, 409);
      assert.equal((await client.getStocks("3"))[0].costBasis, 23.419);
      await appendSnapshotToDB(3, "2026-09-17", snapshot.stockSnapshots, snapshot.portfolioSnap, snapshot.stockNames, { sony: holding.code });
      assert.equal((await request("/sync/upload", { portfolios: [{ name: "Main", isActive: true, stocks: [legacy] }] })).status, 409);
      const malformedHistory = { dates: ["2026-09-17"], stocks: {}, names: {}, portfolio: [snapshot.portfolioSnap] };
      assert.equal((await request("/sync/upload", { portfolios: [{ name: "Main", isActive: true, stocks: [holding] }], history: { Main: malformedHistory } })).status, 409);
      assert.equal((await client.getStocks("3"))[0].costBasisCurrency, "USD");
      assert.equal((await sql.query("SELECT calculation_version FROM portfolio_snapshots WHERE portfolio_id=3")).rows[0].calculation_version, 2);
    });
    await t.test("corrected snapshots round-trip; legacy imports cannot replace shared EUR prices", async () => {
      await appendSnapshotToDB(3, "2026-09-17", { sony: { p: 1, v: 1, g: -99 } }, { totalValue: 1, totalCost: 100, gainLossPercent: -99 }, { sony: "SONY" }, { sony: holding.code });
      const history = await client.getHistory("3");
      assert.equal(history.portfolio[0].calculationVersion, 2);
      assert.ok(history.portfolio[0].totalValue > 1000);
      assert.equal((await request("/sync/upload", { portfolios: [{ name: "Main", isActive: true, stocks: [holding] }], history: { Main: history } })).status, 200);
      const result = await client.getHistory((await client.getPortfolioMeta()).activeId);
      assert.ok(Math.abs(result.portfolio[0].totalValue - 1190.75 / 1.15) < 1e-8);
      assert.equal(result.portfolio[0].calculationVersion, 2);
      const oldHolding = { ...holding, id: "legacy-upload" };
      assert.equal((await request("/sync/upload?strategy=merge", { portfolios: [{ name: "Old", isActive: false, stocks: [oldHolding] }], history: { Old: { dates: ["2026-09-17"], stocks: { "legacy-upload": [{ p: 23.815, v: 1190.75, g: 1.69 }] }, portfolio: [{ totalValue: 1190.75, totalCost: 1170.95, gainLossPercent: 1.69 }], names: { "legacy-upload": "SONY" } } } })).status, 200);
      assert.ok(Math.abs((await sql.query("SELECT price FROM stock_prices WHERE code=$1 AND date='2026-09-17'", [holding.code])).rows[0].price - 23.815 / 1.15) < 1e-8);
    });
    await t.test("future snapshots use EUR; stale and missing quotes do not write a snapshot", async () => {
      const today = new Date().toISOString().slice(0, 10);
      await sql.query("DELETE FROM portfolio_snapshots WHERE date=$1", [today]);
      await computeAllSnapshots(new Map([[quoteKey(holding.code), { ...quote, status: "stale" }]]));
      assert.equal((await sql.query("SELECT count(*)::int AS n FROM portfolio_snapshots WHERE date=$1", [today])).rows[0].n, 0);
      await computeAllSnapshots(new Map());
      assert.equal((await sql.query("SELECT count(*)::int AS n FROM portfolio_snapshots WHERE date=$1", [today])).rows[0].n, 0);
      await computeAllSnapshots(new Map([[quoteKey(holding.code), quote]]));
      const row = (await sql.query("SELECT * FROM portfolio_snapshots WHERE portfolio_id=(SELECT portfolio_id FROM portfolio_stocks WHERE id='sony') AND date=$1", [today])).rows[0];
      assert.equal(row.calculation_version, 2);
      assert.ok(Math.abs(row.total_value - 1190.75 / 1.15) < 1e-8);
    });
    await t.test("contributions convert USD purchase costs into EUR", async () => {
      const { trackContribution } = await import("../apps/backend/src/utils/contributions.ts");
      await trackContribution(Number((await client.getPortfolioMeta()).activeId), 50, 23.419, "stock", "USD");
      const row = (await sql.query("SELECT amount_stocks FROM contribution_records WHERE portfolio_id=(SELECT portfolio_id FROM portfolio_stocks WHERE id='sony')")).rows[0];
      assert.ok(Math.abs(row.amount_stocks - 1170.95 / 1.15) < 1e-8);
    });
    await t.test("ordered quote API keeps failures as null and retains persisted quotes", async () => {
      const response = await request("/quotes", { stocks: [{ code: holding.code }, { code: "MISSING" }, { code: holding.code }] });
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.deepEqual(body.quotes.map((q: typeof quote | null) => q?.currency ?? null), ["USD", null, "USD"]);
    });
    await t.test("wealth migration is repeatable and account assets are private, free-tier and sequence-independent", async () => {
      const migration = await readFile(new URL("../apps/backend/drizzle/0016_manual_assets.sql", import.meta.url), "utf8");
      await sql.query(migration); await sql.query(migration);
      const input = { name: "Livret A", kind: "livret_a", value: 15000, currency: "EUR" };
      const freeToken = jwt.sign({ userId: "1", email: "owner@example.test", tier: "free" }, process.env.JWT_SECRET!);
      const otherToken = jwt.sign({ userId: "2", email: "other@example.test", tier: "paid" }, process.env.JWT_SECRET!);
      const create = await fetch(baseUrl + "/wealth/assets", { method: "POST", headers: { ...headers, Authorization: `Bearer ${freeToken}` }, body: JSON.stringify(input) });
      assert.equal(create.status, 201);
      const asset = await create.json();
      assert.equal(asset.name, "Livret A"); assert.match(asset.id, /^[a-f0-9-]{36}$/);
      assert.ok(Date.parse(asset.updatedAt));
      assert.equal((await fetch(baseUrl + "/wealth")).status, 401);
      for (const body of [{ ...input, value: -1 }, { ...input, value: null }, { ...input, currency: "GBX" }, { ...input, kind: "stock" }, { ...input, name: "  " }]) {
        assert.equal((await request("/wealth/assets", body)).status, 400);
      }
      assert.equal((await request(`/wealth/assets/${asset.id}`, {}, "PATCH")).status, 400);
      assert.equal((await fetch(baseUrl + `/wealth/assets/${asset.id}`, { method: "PATCH", headers: { ...headers, Authorization: `Bearer ${otherToken}` }, body: JSON.stringify({ value: 1 }) })).status, 404);
      assert.equal((await fetch(baseUrl + `/wealth/assets/${asset.id}`, { method: "DELETE", headers: { ...headers, Authorization: `Bearer ${otherToken}` } })).status, 404);
      const otherWealth = await fetch(baseUrl + "/wealth", { headers: { ...headers, Authorization: `Bearer ${otherToken}` } }).then(response => response.json());
      assert.deepEqual(otherWealth.manualAssets, []);
      const otherCreated = await fetch(baseUrl + "/wealth/assets", { method: "POST", headers: { ...headers, Authorization: `Bearer ${otherToken}` }, body: JSON.stringify({ ...input, name: "Épargne privée", value: 777 }) });
      assert.equal(otherCreated.status, 201);
      const wealth = await client.getWealth();
      assert.equal(wealth.manualAssets.length, 1);
      await sql.query("INSERT INTO shared_portfolios(id,portfolio_id,user_id) VALUES ('wealth-share-fixture',$1,1)", [Number(wealth.portfolios[0].id)]);
      const shared = await fetch(baseUrl + "/share/wealth-share-fixture").then(response => response.json());
      assert.ok(!("manualAssets" in shared));
      assert.ok(!JSON.stringify(shared).includes(asset.id));
      assert.ok(wealth.portfolios.length >= 2);
      assert.ok(!wealth.portfolios.some(portfolio => portfolio.name === "Other"));
      await client.updateManualAsset(asset.id, { value: 0 });
      assert.equal((await client.getWealth()).manualAssets[0].value, 0);
      const concurrent = await Promise.all(Array.from({ length: 5 }, (_, index) => client.addManualAsset({ ...input, name: `Épargne ${index}` })));
      assert.equal(new Set(concurrent.map(asset => asset.id)).size, 5);
      assert.equal((await client.getWealth()).manualAssets.length, 6);
      for (const asset of concurrent) await client.removeManualAsset(asset.id);
      assert.equal((await sql.query("SELECT has_sequence_privilege('folioma_app', 'manual_assets_id_seq', 'USAGE') AS allowed")).rows[0].allowed, false);
      const restricted = await sql.connect();
      try {
        await restricted.query("BEGIN"); await restricted.query("SET LOCAL ROLE folioma_app");
        await restricted.query("INSERT INTO manual_assets(id,asset_id,user_id,name,kind,value,currency) VALUES (99999,'restricted-test',1,'Test','cash',0,'EUR')");
      } finally { await restricted.query("ROLLBACK"); restricted.release(); }
    });
    await t.test("wealth sync preserves omitted assets and round-trips replace/merge without duplication or cross-user writes", async () => {
      const assets = (await client.getWealth()).manualAssets;
      const download = await client.syncDownload();
      assert.deepEqual(download.manualAssets, assets);
      const backup = { portfolios: download.portfolios.map(portfolio => ({ name: portfolio.name, isActive: portfolio.isActive, stocks: portfolio.stocks })),
        history: Object.fromEntries(download.portfolios.map(portfolio => [portfolio.name, download.history[String(portfolio.id)]])) };
      await client.syncUpload(backup);
      assert.deepEqual((await client.getWealth()).manualAssets, assets);
      const changed = { ...assets[0], value: 22000 };
      await client.syncUpload({ portfolios: [], manualAssets: [changed] }, "merge");
      await client.syncUpload({ portfolios: [], manualAssets: [changed] }, "merge");
      assert.deepEqual((await client.getWealth()).manualAssets, [changed]);
      const invalid = await request("/sync/upload", { ...backup, manualAssets: [changed, changed] });
      assert.equal(invalid.status, 400);
      assert.deepEqual((await client.getWealth()).manualAssets, [changed]);
      await client.syncUpload({ ...backup, manualAssets: [] });
      assert.deepEqual((await client.getWealth()).manualAssets, []);
      await client.syncUpload({ portfolios: [], manualAssets: [changed] }, "merge");
      await client.removeManualAsset(changed.id);
      assert.deepEqual((await client.getWealth()).manualAssets, []);
      const [other] = (await sql.query("SELECT asset_id, value FROM manual_assets WHERE user_id=2")).rows;
      assert.equal(other.value, 777);
      await client.syncUpload({ portfolios: [], manualAssets: [{ ...changed, id: other.asset_id, value: 999 }] }, "merge");
      assert.equal((await sql.query("SELECT value FROM manual_assets WHERE user_id=2 AND asset_id=$1", [other.asset_id])).rows[0].value, 777);
      await client.removeManualAsset(other.asset_id);
    });
  } finally {
    globalThis.fetch = realFetch;
    await stop?.(); await closeDB?.(); await sql.end();
  }
});
