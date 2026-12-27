import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";
import { calculateContributionPlan, contributionPositions, contributionPreview, contributionDraft, currentContributionTargets, createContributionPlanner, CONTRIBUTION_DEMO } from "@folioma/core";
import { createApiClient } from "@folioma/api-client";
import type { ContributionPlanContext, ContributionPlanSettings, StockQuote, UserStock } from "@folioma/shared-types";

const context = () => structuredClone(CONTRIBUTION_DEMO);
const close = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);
const quote = (price: number, currency = "EUR"): StockQuote => ({ name: "Titre", code: "TEST", today: { current: price, opening: price, high: price, low: price, previous: price, volume: 1, variation: 0 }, currency, fetchedAt: "2026-11-29T10:00:00Z", status: "fresh" }) as StockQuote;

test("buy-only plan funds underweight holdings, includes remaining cash and preserves positions", () => {
  const c = context(), original = structuredClone(c);
  const result = calculateContributionPlan(c.positions, c.settings!);
  assert.equal(result.rows[0].buyShares, 0);
  assert.equal(result.rows[1].buyShares, 15);
  assert.equal(result.invested, 300);
  assert.equal(result.remainingCash, 0);
  assert.equal(result.beforeValue, 1000);
  assert.equal(result.afterValue, 1300);
  close(result.rows[0].afterPercent, 800 / 1300 * 100);
  assert.deepEqual(c, original);
  const small = calculateContributionPlan(c.positions, { ...c.settings!, budget: 10 });
  assert.equal(small.invested, 0); assert.equal(small.remainingCash, 10);
  close(small.rows.reduce((sum, row) => sum + row.afterPercent, small.cashPercent), 100);
});

test("fractional shares, crypto, zero targets and zero holdings keep quantities and budgets consistent", () => {
  const c = context();
  const result = calculateContributionPlan(c.positions, { ...c.settings!, budget: 10, fractionalShares: true });
  assert.equal(result.rows[1].buyShares, .5);
  const crypto = calculateContributionPlan(c.positions.map(position => ({ ...position, assetType: "crypto" })), { ...c.settings!, budget: 10 });
  assert.equal(crypto.rows[1].buyShares, .5);
  const zero = calculateContributionPlan(c.positions.map(position => ({ ...position, shares: 0 })), c.settings!);
  assert.ok(zero.rows.every(row => row.beforePercent === 0));
  assert.ok(zero.remainingCash >= 0);
  const targetZero = { ...c.settings!, targets: c.settings!.targets.map((row, index) => ({ ...row, percent: index ? 100 : 0 })) };
  assert.equal(calculateContributionPlan(c.positions, targetZero).rows[0].buyShares, 0);
});

test("French input, 100% totals, changed positions and absent valuations cannot fabricate a plan", () => {
  const c = context(), draft = contributionDraft(c);
  draft.budget = "300,25"; draft.targets[c.positions[0].key] = "60,00";
  assert.ok(contributionPreview(c, draft).result);
  for (const budget of ["", "-1", "1e3", "0", "1,234", "Infinity"]) assert.equal(contributionPreview(c, { ...draft, budget }).result, null);
  assert.throws(() => calculateContributionPlan(c.positions, { ...c.settings!, targets: [c.settings!.targets[0], c.settings!.targets[0]] }));
  assert.throws(() => calculateContributionPlan(c.positions, { ...c.settings!, targets: [{ key: "stock:unknown", percent: 100 }] }));
  assert.throws(() => calculateContributionPlan(c.positions.map(position => ({ ...position, priceEur: null })), c.settings!));
  assert.throws(() => calculateContributionPlan(c.positions.map(position => ({ ...position, shares: -1 })), c.settings!));
  assert.throws(() => calculateContributionPlan(c.positions, { ...c.settings!, targets: c.settings!.targets.map(target => ({ ...target, percent: 50.001 })) }));
});

test("current allocation rounding totals exactly 100 and requires complete nonzero valuations", () => {
  const c = context();
  const positions = [...c.positions, { ...c.positions[0], key: "third" }].map(position => ({ ...position, shares: 1, priceEur: 1 }));
  const targets = currentContributionTargets(positions)!;
  assert.equal(Object.values(targets).reduce((sum, value) => sum + Number(value), 0), 100);
  assert.equal(currentContributionTargets(positions.map(position => ({ ...position, priceEur: null }))), null);
  assert.equal(currentContributionTargets(positions.map(position => ({ ...position, shares: 0 }))), null);
});

test("valuation combines lots, distinguishes assets sharing a code, and converts USD and pence once", () => {
  const holding: UserStock = { id: "1", code: "SAME", shares: 2, costBasis: 999, assetType: "stock" };
  const rows = contributionPositions([holding, { ...holding, id: "2" }, { ...holding, id: "3", assetType: "crypto" }, { ...holding, id: "4", code: "PENCE" }],
    [quote(100, "USD"), quote(100, "USD"), quote(5), quote(250, "GBX")], { rates: { EUR: 1, USD: 2, GBP: .5 }, status: "fresh" });
  assert.equal(rows.length, 3);
  assert.equal(rows.find(row => row.key === "stock:SAME")!.shares, 4);
  assert.equal(rows.find(row => row.key === "stock:SAME")!.priceEur, 50);
  assert.equal(rows.find(row => row.key === "stock:PENCE")!.priceEur, 5);
  const unknown = contributionPositions([holding], [quote(100, "USD")], { rates: { USD: 2 }, status: "unavailable" });
  assert.equal(unknown[0].priceEur, null);
  assert.equal(contributionPositions([holding], [null], { rates: { EUR: 1 }, status: "fresh" })[0].priceEur, null);
});

test("varied prices and budgets conserve money, never sell and never exceed the deposit", () => {
  let seed = 57;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
  for (let iteration = 0; iteration < 1000; iteration++) {
    const c = context(), percent = Math.floor(random() * 10001) / 100;
    c.positions = c.positions.map(position => ({ ...position, priceEur: (Math.floor(random() * 100000) + 1) / 100, shares: random() * 100 }));
    const settings = { budget: (Math.floor(random() * 10000000) + 1) / 100, fractionalShares: iteration % 2 === 0, targets: [{ key: c.positions[0].key, percent }, { key: c.positions[1].key, percent: (10000 - Math.round(percent * 100)) / 100 }] };
    const result = calculateContributionPlan(c.positions, settings);
    assert.ok(result.remainingCash >= 0); assert.ok(result.invested <= settings.budget);
    close(result.remainingCash + result.invested, settings.budget);
    close(result.rows.reduce((sum, row) => sum + row.afterPercent, result.cashPercent), 100);
    for (const row of result.rows) { assert.ok(row.buyShares >= 0); assert.ok(row.buyShares * row.priceEur! <= row.buyValue + 1e-8); if (!settings.fractionalShares) assert.equal(row.buyShares % 1, 0); }
  }
});

test("store preserves edits during save, retries reads and forgets private data on access denial", async () => {
  let response: Promise<ContributionPlanSettings> | null = null, failure = false;
  const store = createContributionPlanner({ premium: true, load: async () => { if (failure) throw new Error("offline"); return context(); }, save: async settings => response ?? settings });
  await store.refresh(); store.budget("400");
  let finish!: (value: ContributionPlanSettings) => void;
  response = new Promise(resolve => { finish = resolve; });
  const save = store.save(); store.budget("500"); finish(context().settings!); await save;
  assert.equal(store.getSnapshot().draft!.budget, "500"); assert.equal(store.getSnapshot().dirty, true);
  failure = true; await store.refresh(); assert.equal(store.getSnapshot().status, "error");
  failure = false; await store.refresh(); assert.equal(store.getSnapshot().draft!.budget, "500");
  const denied = createContributionPlanner({ premium: true, load: async () => context(), save: async () => { throw Object.assign(new Error("Premium requis"), { status: 403 }); } });
  await denied.refresh(); await denied.save();
  assert.equal(denied.getSnapshot().status, "forbidden"); assert.equal(denied.getSnapshot().context, null); assert.equal(denied.getSnapshot().draft, null);
});

test("a disposed request cannot reintroduce an old portfolio and the free demo never calls the API", async () => {
  let finish!: (value: ContributionPlanContext) => void;
  const response = new Promise<ContributionPlanContext>(resolve => { finish = resolve; });
  const store = createContributionPlanner({ premium: true, load: () => response, save: async settings => settings });
  const pending = store.refresh(); store.dispose(); finish(context()); await pending;
  assert.equal(store.getSnapshot().context, null);
  const demo = createContributionPlanner({ premium: false, load: async () => { assert.fail("Demo network request"); }, save: async () => { assert.fail("Demo write"); } });
  await demo.refresh(); await demo.save(); assert.ok(demo.getSnapshot().context); demo.budget("500"); assert.equal(demo.getSnapshot().draft!.budget, "500");
});

Object.assign(process.env, { JWT_SECRET: "contribution-test", BILLING_ENABLED: "true", STRIPE_SECRET_KEY: "fixture", STRIPE_WEBHOOK_SECRET: "fixture" });
test("Premium API and client enforce current entitlement, ownership, validation and private responses", async () => {
  const { createContributionPlanRoutes } = await import("../apps/backend/src/routes/contribution-plans.routes.ts");
  let paid = true, writes = 0, settings: ContributionPlanSettings | null = null;
  const holdings: UserStock[] = [{ id: "1", code: "A", shares: 2, costBasis: 10, assetType: "stock" }];
  const app = express(); app.use(express.json()); app.use("/contribution-plans", createContributionPlanRoutes({ paid: async () => paid,
    portfolio: async (userId, id) => userId === 1 && id === 11 ? { id, name: "PEA", settings, holdings } : null,
    quotes: async () => [quote(10)], rates: async () => ({ base: "EUR", rates: { EUR: 1 }, updatedAt: new Date().toISOString(), status: "fresh" }),
    save: async (_uid, _id, value) => { writes++; settings = value; return true; },
  }));
  const server = app.listen(0, "127.0.0.1"); await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address(); assert.ok(address && typeof address === "object");
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const token = jwt.sign({ userId: "1", tier: "paid" }, process.env.JWT_SECRET!);
  const request = (path = "11", body?: unknown, auth: string | null = token) => fetch(`${baseUrl}/contribution-plans/${path}`, { method: body ? "PUT" : "GET", headers: { "Content-Type": "application/json", ...(auth ? { Authorization: `Bearer ${auth}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  try {
    assert.equal((await request("11", undefined, null)).status, 401);
    assert.equal((await request("11", undefined, jwt.sign({ userId: "1" }, process.env.JWT_SECRET!, { expiresIn: -1 }))).status, 401);
    paid = false; assert.equal((await request()).status, 403); paid = true;
    assert.equal((await request("12")).status, 404);
    assert.equal((await request("11", undefined, jwt.sign({ userId: "2" }, process.env.JWT_SECRET!))).status, 404);
    assert.equal((await request("11abc")).status, 400);
    const read = await request(); assert.equal(read.status, 200); assert.match(read.headers.get("cache-control")!, /no-store/);
    const valid: ContributionPlanSettings = { budget: 100, fractionalShares: false, targets: [{ key: "stock:A", percent: 100 }] };
    for (const invalid of [{ ...valid, budget: -1 }, { ...valid, targets: [{ key: "stock:A", percent: 99 }] }, { ...valid, targets: [{ key: "stock:SECRET", percent: 100 }] }, { ...valid, userId: 2 }]) assert.equal((await request("11", invalid)).status, 400);
    const client = createApiClient({ baseUrl, deviceLabel: "test", storage: { get: async () => ({ user: { id: 1, email: "fixture@example.test", tier: "paid" }, tokens: { accessToken: token, refreshToken: "fixture", expiresAt: Date.now() + 100000 } }), set: async () => {}, clear: async () => {} } });
    await client.saveContributionPlan("11", valid);
    assert.deepEqual((await client.getContributionPlan("11")).settings, valid); assert.equal(writes, 1);
    paid = false; await assert.rejects(() => client.saveContributionPlan("11", valid), error => (error as { status: number }).status === 403); assert.equal(writes, 1);
  } finally { await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
});
