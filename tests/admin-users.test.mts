import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import jwt from "jsonwebtoken";
import { createApiClient } from "@folioma/api-client";

const databaseUrl = process.env.FOLIOMA_TEST_DATABASE_URL;
test(
  "admin users: access, pagination and complete owner-scoped holdings on read-only PostgreSQL",
  { skip: !databaseUrl },
  async (t) => {
    const target = new URL(databaseUrl!);
    assert.ok(
      ["localhost", "127.0.0.1"].includes(target.hostname) &&
        target.pathname === "/folioma_test",
    );
    const readOnlyUrl = new URL(target);
    readOnlyUrl.searchParams.set(
      "options",
      "-c default_transaction_read_only=on",
    );
    Object.assign(process.env, {
      DATABASE_URL: readOnlyUrl.href,
      JWT_SECRET: "admin-users-isolated-test",
      BILLING_ENABLED: "true",
      STRIPE_SECRET_KEY: "sk_test_fixture",
      STRIPE_WEBHOOK_SECRET: "whsec_fixture",
      ADMIN_EMAILS: " OWNER@EXAMPLE.TEST ",
      ANALYTICS_ENABLED: "false",
      FOLIOMA_META_ENABLED: "false",
      OAUTH_JWKS: "",
      OAUTH_COOKIE_KEYS: "",
    });
    const sql = new pg.Pool({ connectionString: databaseUrl });
    const { createApp } = await import("../apps/backend/src/app.ts");
    const { closeDB } = await import("../apps/backend/src/db/index.ts");
    const server = createApp().listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const address = server.address();
    assert.ok(address && typeof address === "object");
    const baseUrl = `http://127.0.0.1:${address.port}/api`;
    const sign = (
      userId: string,
      email = "owner@example.test",
      expiresIn = 3600,
    ) =>
      jwt.sign(
        { userId, email, tier: "paid", isAdmin: true },
        process.env.JWT_SECRET!,
        { expiresIn },
      );
    const token = sign("1");
    const request = (
      path: string,
      accessToken: string | null = token,
      method = "GET",
    ) =>
      fetch(`${baseUrl}${path}`, {
        method,
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      });
    const client = createApiClient({
      baseUrl,
      deviceLabel: "test",
      storage: {
        get: async () => ({
          tokens: {
            accessToken: token,
            refreshToken: "unused",
            expiresAt: Date.now() + 3600000,
          },
          user: { id: 1, email: "owner@example.test", tier: "free" },
        }),
        set: async () => {},
        clear: async () => {},
      },
    });
    try {
      await sql.query("TRUNCATE users CASCADE");
      for (let id = 1; id <= 32; id++) {
        const email =
          (
            {
              1: "owner@example.test",
              2: "alice@example.test",
              3: "other@example.test",
              5: "zero@example.test",
              6: "literal_%@example.test",
            } as Record<number, string>
          )[id] ?? `user${id}@example.test`;
        await sql.query(
          "INSERT INTO users(id,email,tier,created_at,password_hash,google_id,stripe_customer_id) VALUES ($1,$2,$3,'2026-11-20T12:00:00','sensitive-password',$4,$5)",
          [
            id,
            email,
            id === 2 ? "paid" : "free",
            `google-${id}`,
            `customer-${id}`,
          ],
        );
      }
      await sql.query(
        "INSERT INTO portfolios(id,user_id,name,is_active) VALUES (10,2,'PEA',true),(11,2,'Long terme',false),(12,3,'Autre compte',true),(13,4,'Vide',true)",
      );
      await sql.query(
        "INSERT INTO portfolio_stocks(id,portfolio_id,code,shares,cost_basis,cost_basis_currency,asset_type) VALUES ('a',10,'SONY',2,23.419,'USD','stock'),('b',10,'BTC',0.025,60000,'EUR','crypto'),('c',11,'MISSING',3,10,'GBP',null),('secret',12,'OTHER',999,1,'EUR','stock')",
      );
      await sql.query(
        "INSERT INTO manual_assets(id,asset_id,user_id,name,kind,value,currency) VALUES (1,'savings',2,'Livret A','livret_a',10000,'EUR'),(2,'cash',2,'Compte USD','cash',200,'USD'),(3,'other',3,'Actif privé','property',999999,'EUR'),(4,'zero',5,'Solde nul','cash',0,'EUR')",
      );

      await t.test(
        "rejects anonymous, expired, forged admin claims and removed accounts before data access",
        async () => {
          for (const path of [
            "/admin/users",
            "/admin/users/2",
            "/admin/analytics",
          ]) {
            assert.equal((await request(path, null)).status, 401);
            assert.equal(
              (await request(path, sign("1", "owner@example.test", -1))).status,
              401,
            );
            assert.equal((await request(path, sign("3"))).status, 403);
            assert.equal((await request(path, sign("99999"))).status, 403);
            assert.equal((await request(path, sign("NaN"))).status, 401);
          }
          const denied = await request("/admin/users/2", sign("3"));
          assert.equal(
            denied.headers.get("cache-control"),
            "private, no-store",
          );
          assert.deepEqual(await denied.json(), {
            error: "Accès réservé aux administrateurs.",
          });
        },
      );
      await t.test(
        "works with analytics disabled and paginates stably without multiplying counts",
        async () => {
          assert.equal((await request("/admin/analytics")).status, 503);
          const first = await client.getAdminUsers();
          const second = await client.getAdminUsers({ page: 2 });
          assert.equal(first.total, 32);
          assert.equal(first.pageSize, 25);
          assert.equal(first.items.length, 25);
          assert.equal(first.items[0].id, 32);
          assert.equal(second.items.length, 7);
          assert.equal(
            new Set([...first.items, ...second.items].map((user) => user.id))
              .size,
            32,
          );
          const alice = second.items.find((user) => user.id === 2)!;
          assert.equal(alice.portfolioCount, 2);
          assert.equal(alice.holdingCount, 3);
          assert.equal(alice.manualAssetCount, 2);
          assert.deepEqual(
            Object.keys(alice).sort(),
            [
              "id",
              "email",
              "tier",
              "createdAt",
              "portfolioCount",
              "holdingCount",
              "manualAssetCount",
            ].sort(),
          );
          const empty = second.items.find((user) => user.id === 4)!;
          assert.equal(empty.portfolioCount, 1);
          assert.equal(empty.holdingCount, 0);
          assert.equal(empty.manualAssetCount, 0);
          assert.equal(
            (await request("/admin/users")).headers.get("cache-control"),
            "private, no-store",
          );
        },
      );
      await t.test(
        "filters email, exact ID, plan and asset existence including zero-valued manual assets",
        async () => {
          assert.deepEqual(
            (await client.getAdminUsers({ q: "ALICE" })).items.map(
              (user) => user.id,
            ),
            [2],
          );
          assert.deepEqual(
            (await client.getAdminUsers({ q: "2", tier: "paid" })).items.map(
              (user) => user.id,
            ),
            [2],
          );
          assert.deepEqual(
            (await client.getAdminUsers({ q: "_%" })).items.map(
              (user) => user.id,
            ),
            [6],
          );
          assert.equal(
            (await client.getAdminUsers({ q: "' OR 1=1 --" })).total,
            0,
          );
          assert.equal(
            (await client.getAdminUsers({ tier: "free" })).total,
            31,
          );
          assert.equal((await client.getAdminUsers({ tier: "paid" })).total, 1);
          assert.deepEqual(
            (await client.getAdminUsers({ assets: "with" })).items.map(
              (user) => user.id,
            ),
            [5, 3, 2],
          );
          assert.equal(
            (await client.getAdminUsers({ assets: "without" })).total,
            29,
          );
          assert.equal((await client.getAdminUsers({ q: "nothing" })).total, 0);
          assert.deepEqual(
            (await client.getAdminUsers({ page: 20 })).items,
            [],
          );
        },
      );
      await t.test(
        "returns every owned portfolio and each manual asset once with no secrets or other user's data",
        async () => {
          const detail = await client.getAdminUser(2);
          assert.deepEqual(
            detail.portfolios.map((portfolio) => [
              portfolio.id,
              portfolio.isActive,
            ]),
            [
              ["10", true],
              ["11", false],
            ],
          );
          assert.deepEqual(detail.portfolios[0].stocks[0], {
            id: "b",
            code: "BTC",
            shares: 0.025,
            costBasis: 60000,
            costBasisCurrency: "EUR",
            assetType: "crypto",
          });
          assert.equal(detail.portfolios[0].stocks[1].costBasisCurrency, "USD");
          assert.equal(detail.portfolios[1].stocks[0].assetType, "stock");
          assert.deepEqual(
            detail.manualAssets.map((asset) => asset.id),
            ["savings", "cash"],
          );
          const raw = JSON.stringify(detail);
          for (const forbidden of [
            "password",
            "google",
            "customer",
            "stripe",
            "secret",
            "Actif privé",
            "999999",
          ])
            assert.ok(!raw.includes(forbidden), forbidden);
          const empty = await client.getAdminUser(1);
          assert.deepEqual(empty.portfolios, []);
          assert.deepEqual(empty.manualAssets, []);
          const emptyPortfolio = await client.getAdminUser(4);
          assert.deepEqual(emptyPortfolio.portfolios[0].stocks, []);
          assert.equal(
            (await request("/admin/users/2")).headers.get("cache-control"),
            "private, no-store",
          );
        },
      );
      await t.test(
        "validates input and propagates errors through the API client",
        async () => {
          for (const path of [
            "?page=0",
            "?page=1.5",
            "?page=1000001",
            "?tier=admin",
            "?assets=invalid",
            "?q=" + "a".repeat(256),
            "/0",
            "/1.2",
            "/2147483648",
            "/abc",
          ])
            assert.equal(
              (await request(`/admin/users${path}`)).status,
              400,
              path,
            );
          assert.equal((await request("/admin/users/99999")).status, 404);
          await assert.rejects(
            client.getAdminUser(99999),
            (error) =>
              error instanceof Error &&
              "status" in error &&
              error.status === 404,
          );
          assert.equal(
            (await request("/admin/users/2", token, "DELETE")).status,
            404,
          );
        },
      );
      await t.test(
        "refresh sees database edits and revocation immediately even with an old token",
        async () => {
          await sql.query("UPDATE portfolio_stocks SET shares=4 WHERE id='a'");
          assert.equal(
            (await client.getAdminUser(2)).portfolios[0].stocks.find(
              (stock) => stock.id === "a",
            )?.shares,
            4,
          );
          await sql.query(
            "UPDATE users SET email='revoked@example.test' WHERE id=1",
          );
          assert.equal((await request("/admin/users")).status, 403);
          assert.equal((await request("/admin/users/2")).status, 403);
          assert.equal((await request("/admin/analytics")).status, 403);
          await sql.query("DELETE FROM users WHERE id=1");
          assert.equal((await request("/admin/users")).status, 403);
        },
      );
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
      await closeDB();
      await sql.end();
    }
  },
);
