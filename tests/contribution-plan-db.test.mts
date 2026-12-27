import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import jwt from "jsonwebtoken";
import type { ContributionPlanSettings } from "@folioma/shared-types";

const url = process.env.FOLIOMA_TEST_DATABASE_URL;
test("actual PostgreSQL saves per-portfolio plans without changing holdings and enforces downgrade", { skip: !url }, async () => {
  const target = new URL(url!);
  assert.ok(["localhost", "127.0.0.1"].includes(target.hostname) && target.pathname === "/folioma_test");
  Object.assign(process.env, { DATABASE_URL: url, JWT_SECRET: "contribution-db", BILLING_ENABLED: "true", STRIPE_SECRET_KEY: "fixture", STRIPE_WEBHOOK_SECRET: "fixture" });
  const sql = new pg.Pool({ connectionString: url });
  const { createApp } = await import("../apps/backend/src/app.ts");
  const { closeDB } = await import("../apps/backend/src/db/index.ts");
  const server = createApp().listen(0, "127.0.0.1"); await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address(); assert.ok(address && typeof address === "object");
  const token = jwt.sign({ userId: "97001", tier: "paid" }, process.env.JWT_SECRET!);
  const settings: ContributionPlanSettings = { budget: 300, fractionalShares: false, targets: [{ key: "stock:FIXTURE", percent: 100 }] };
  const save = (id = 97011) => fetch(`http://127.0.0.1:${address.port}/api/contribution-plans/${id}`, { method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(settings) });
  try {
    await sql.query("INSERT INTO users(id,email,tier) VALUES (97001,'contribution@example.test','paid'),(97002,'other-plan@example.test','paid')");
    await sql.query("INSERT INTO portfolios(id,user_id,name) VALUES (97011,97001,'PEA'),(97012,97002,'Private')");
    await sql.query("INSERT INTO portfolio_stocks(id,portfolio_id,code,shares,cost_basis,asset_type) VALUES ('contribution-position',97011,'FIXTURE',2,17,'stock')");
    assert.equal((await save()).status, 200);
    assert.deepEqual((await sql.query("SELECT contribution_plan FROM portfolios WHERE id=97011")).rows[0].contribution_plan, settings);
    assert.equal((await save(97012)).status, 404);
    assert.equal((await sql.query("SELECT contribution_plan FROM portfolios WHERE id=97012")).rows[0].contribution_plan, null);
    assert.equal((await sql.query("SELECT shares FROM portfolio_stocks WHERE id='contribution-position'")).rows[0].shares, 2);
    assert.equal((await sql.query("SELECT COUNT(*)::int AS n FROM contribution_records WHERE portfolio_id=97011")).rows[0].n, 0);
    await sql.query("UPDATE users SET tier='free' WHERE id=97001");
    assert.equal((await save()).status, 403);
    await sql.query("BEGIN; SET LOCAL ROLE folioma_app");
    await sql.query("UPDATE portfolios SET contribution_plan=$1 WHERE id=97011", [JSON.stringify(settings)]);
    await sql.query("ROLLBACK");
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await sql.query("DELETE FROM users WHERE id IN (97001,97002)"); await sql.end(); await closeDB();
  }
});
