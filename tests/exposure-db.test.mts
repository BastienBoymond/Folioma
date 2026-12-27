import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import pg from "pg";
import { ETF_SOURCES, parseIsharesComposition } from "@folioma/core";
import { exposureCompositions } from "./fixtures/exposure.mts";
import { detailedCsv, detailedJson } from "./fixtures/ishares-details.mts";

const url = process.env.FOLIOMA_TEST_DATABASE_URL;
test("mounted exposure API reads Premium entitlement and compositions from actual PostgreSQL", { skip: !url }, async () => {
  const target = new URL(url!);
  assert.ok(["localhost", "127.0.0.1"].includes(target.hostname) && target.pathname === "/folioma_test");
  Object.assign(process.env, { DATABASE_URL: url, JWT_SECRET: "exposure-db-fixture", BILLING_ENABLED: "true", STRIPE_SECRET_KEY: "fixture", STRIPE_WEBHOOK_SECRET: "fixture" });
  const sql = new pg.Pool({ connectionString: url });
  const { createApp } = await import("../apps/backend/src/app.ts");
  const { marketStorage } = await import("../apps/backend/src/services/market-data.service.ts");
  const { closeDB } = await import("../apps/backend/src/db/index.ts");
  const server = createApp().listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address(); assert.ok(address && typeof address === "object");
  const endpoint = `http://127.0.0.1:${address.port}/api/etf-compositions`;
  const token = jwt.sign({ userId: "90001", tier: "paid" }, process.env.JWT_SECRET!);
  const request = (accessToken: string, includeEstimates = false) => fetch(endpoint, { method: "POST", headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" }, body: JSON.stringify({ isins: [exposureCompositions[0].isin], ...(includeEstimates ? { includeEstimates } : {}) }) });
  try {
    await sql.query("INSERT INTO users(id,email,tier) VALUES (90001,'exposure-db@example.test','paid')");
    await marketStorage.set(`etf-composition:v1:${exposureCompositions[0].isin}`, { ...exposureCompositions[0], fetchedAt: new Date().toISOString() });
    const premium = await request(token); assert.equal(premium.status, 200);
    const result = await premium.json(); assert.equal(result.compositions[0].holdings[0].weight, .05);
    await marketStorage.set("etf-composition:v3:IE00B4L5Y983", { ...parseIsharesComposition(detailedCsv, ETF_SOURCES[3], detailedJson), fetchedAt: new Date().toISOString() });
    const estimated = await request(token, true); assert.equal(estimated.status, 200);
    const detailed = (await estimated.json()).compositions[0];
    assert.equal(detailed.isin, exposureCompositions[0].isin); assert.equal(detailed.estimate.referenceIsin, "IE00B4L5Y983");
    assert.ok(Math.abs(detailed.holdings[0].weight - .0373129) < 1e-12);
    assert.equal(detailed.holdings[0].companyId, "isin:NL0010273215");
    assert.match(detailed.source.detailsUrl, /asOfDate=20261126$/);
    assert.equal((await (await request(token)).json()).compositions[0].estimate, undefined);
    await sql.query("UPDATE users SET tier='free' WHERE id=90001");
    assert.equal((await request(token)).status, 403, "Downgrade overrides the paid JWT immediately");
    assert.equal((await request(token, true)).status, 403);
    await sql.query("UPDATE users SET tier='paid' WHERE id=90001");
    assert.equal((await request(jwt.sign({ userId: "90001", tier: "free" }, process.env.JWT_SECRET!))).status, 200, "Upgrade does not require a new JWT");
    await sql.query("DELETE FROM users WHERE id=90001");
    assert.equal((await request(token)).status, 403);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await sql.query("DELETE FROM users WHERE id=90001");
    await sql.query("DELETE FROM market_data_cache WHERE key=$1", [`etf-composition:v1:${exposureCompositions[0].isin}`]);
    await sql.query("DELETE FROM market_data_cache WHERE key='etf-composition:v3:IE00B4L5Y983'");
    await sql.end(); await closeDB();
  }
});
