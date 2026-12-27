import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createHash, generateKeyPairSync, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import pg from "pg";
import jwt from "jsonwebtoken";
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { createIntegrationApiClient } from "@folioma/api-client";
import {
  buildAllocationSummary,
  buildWealthSummary,
  createCurrencyState,
  enrichStock,
} from "@folioma/core";
import { quoteKey } from "@folioma/market-data";
import type {
  CreatedIntegrationKey,
  IntegrationPermission,
} from "@folioma/shared-types";

const databaseUrl = process.env.FOLIOMA_TEST_DATABASE_URL;
test(
  "Premium REST, OAuth and MCP use isolated PostgreSQL",
  { skip: !databaseUrl },
  async (t) => {
    const target = new URL(databaseUrl!);
    assert.ok(
      ["127.0.0.1", "localhost"].includes(target.hostname) &&
        target.pathname === "/folioma_test",
    );
    const server = createServer().listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const address = server.address();
    assert.ok(address && typeof address === "object");
    const origin = `http://127.0.0.1:${address.port}`;
    const resource = `${origin}/mcp`;
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    Object.assign(process.env, {
      DATABASE_URL: databaseUrl,
      JWT_SECRET: "integration-test-only-secret",
      BILLING_ENABLED: "true",
      STRIPE_SECRET_KEY: "sk_test_fixture",
      STRIPE_WEBHOOK_SECRET: "whsec_fixture",
      INTEGRATIONS_ORIGIN: origin,
      SITE_URL: "http://127.0.0.1:3101",
      OAUTH_COOKIE_KEYS: randomBytes(32).toString("hex"),
      OAUTH_JWKS: JSON.stringify({
        keys: [
          {
            ...privateKey.export({ format: "jwk" }),
            kid: "integration-test",
            use: "sig",
            alg: "RS256",
          },
        ],
      }),
    });
    const sql = new pg.Pool({ connectionString: databaseUrl });
    const realFetch = globalThis.fetch;
    globalThis.fetch = (input, init) =>
      String(input).startsWith(origin)
        ? realFetch(input, init)
        : Promise.resolve(new Response("unavailable", { status: 429 }));
    let closeDB: (() => Promise<void>) | undefined;
    const session = (id = 1) =>
      jwt.sign(
        { userId: String(id), email: `${id}@example.test`, tier: "paid" },
        process.env.JWT_SECRET!,
      );
    const request = (
      path: string,
      token: string,
      method = "GET",
      body?: unknown,
      requestId?: string,
    ) =>
      fetch(origin + path, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          ...(requestId ? { "Idempotency-Key": requestId } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    const json = async (response: Response, status = 200) => {
      assert.equal(response.status, status, await response.clone().text());
      return response.json();
    };
    const newKey = async (
      permission: IntegrationPermission = "read",
      userId = 1,
    ): Promise<CreatedIntegrationKey> =>
      json(
        await request("/api/integrations/keys", session(userId), "POST", {
          name: `Test ${permission}`,
          permission,
        }),
        201,
      );
    const cookieJar = () => {
      const cookies = new Map<string, string>();
      return async (url: string, init?: RequestInit) => {
        assert.ok(url.startsWith(origin + "/"));
        const response = await fetch(url, {
          ...init,
          redirect: "manual",
          headers: {
            ...Object.fromEntries(new Headers(init?.headers)),
            Cookie: [...cookies]
              .map(([key, value]) => `${key}=${value}`)
              .join("; "),
          },
        });
        for (const cookie of response.headers.getSetCookie()) {
          const first = cookie.split(";")[0];
          const i = first.indexOf("=");
          cookies.set(first.slice(0, i), first.slice(i + 1));
        }
        return response;
      };
    };
    const client = async () =>
      json(
        await fetch(`${origin}/oauth/reg`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            client_name: "Assistant de test",
            redirect_uris: ["https://client.example.test/callback"],
            response_types: ["code"],
            grant_types: ["authorization_code", "refresh_token"],
            token_endpoint_auth_method: "none",
          }),
        }),
        201,
      );
    type OAuthClient = { client_id: string };
    const authorize = async (
      registered: OAuthClient,
      permission: IntegrationPermission = "read",
      approved = true,
      requested = "folioma:read folioma:write",
    ) => {
      const browser = cookieJar();
      const verifier = randomBytes(48).toString("base64url");
      const params = new URLSearchParams({
        client_id: registered.client_id,
        response_type: "code",
        redirect_uri: "https://client.example.test/callback",
        scope: requested,
        resource,
        state: "test-state",
        code_challenge: createHash("sha256")
          .update(verifier)
          .digest("base64url"),
        code_challenge_method: "S256",
      });
      const start = await browser(`${origin}/oauth/auth?${params}`);
      assert.equal(start.status, 303, await start.clone().text());
      const interaction = new URL(start.headers.get("location")!, origin).href;
      const redirect = await browser(interaction);
      assert.equal(redirect.status, 302);
      assert.equal(
        new URL(redirect.headers.get("location")!).pathname,
        "/connect",
      );
      const headers = {
        Authorization: `Bearer ${session()}`,
        Origin: process.env.SITE_URL!,
        "Content-Type": "application/json",
      };
      if (!approved) {
        assert.equal(
          (
            await browser(interaction, {
              method: "POST",
              headers: { ...headers, Origin: "https://other.example.test" },
              body: JSON.stringify({ approved: true, permission: "read" }),
            })
          ).status,
          403,
        );
        assert.equal(
          (
            await browser(interaction, {
              method: "POST",
              headers: {
                Origin: process.env.SITE_URL!,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({ approved: true, permission: "read" }),
            })
          ).status,
          401,
        );
      }
      const consent = await json(await browser(interaction, { headers }));
      assert.equal(consent.clientName, "Assistant de test");
      const result = await json(
        await browser(interaction, {
          method: "POST",
          headers,
          body: JSON.stringify({ approved, permission }),
        }),
      );
      const finish = await browser(result.redirectTo);
      assert.equal(finish.status, 303, await finish.clone().text());
      const callback = new URL(finish.headers.get("location")!);
      assert.equal(
        callback.origin,
        "https://client.example.test",
        callback.href,
      );
      assert.equal(callback.searchParams.get("state"), "test-state");
      return {
        code: callback.searchParams.get("code")!,
        error: callback.searchParams.get("error"),
        verifier,
        clientId: registered.client_id,
      };
    };
    const tokenRequest = (body: Record<string, string>) =>
      fetch(`${origin}/oauth/token`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(body),
      });
    const exchange = (
      authorization: Awaited<ReturnType<typeof authorize>>,
      extra: Record<string, string> = {},
    ) =>
      tokenRequest({
        grant_type: "authorization_code",
        client_id: authorization.clientId,
        redirect_uri: "https://client.example.test/callback",
        code: authorization.code,
        code_verifier: authorization.verifier,
        resource,
        ...extra,
      });
    const connection = async (permission: IntegrationPermission = "read") => {
      const registered = await client();
      const authorization = await authorize(registered, permission);
      return {
        ...(await json(await exchange(authorization))),
        clientId: registered.client_id,
      } as {
        access_token: string;
        refresh_token: string;
        expires_in: number;
        scope: string;
        clientId: string;
      };
    };
    const mcp = async (bearer: string) => {
      const sdk = new Client({ name: "integration-tests", version: "1.0.0" });
      await sdk.connect(
        new StreamableHTTPClientTransport(new URL(resource), {
          requestInit: { headers: { Authorization: `Bearer ${bearer}` } },
        }),
      );
      return sdk;
    };
    const mcpPing = (bearer?: string) =>
      fetch(resource, {
        method: "POST",
        headers: {
          ...(bearer === undefined ? {} : { Authorization: `Bearer ${bearer}` }),
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
          "MCP-Protocol-Version": "2025-11-25",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
      });
    const assertMcpAuthError = (response: Response, status = 401) => {
      assert.equal(response.status, status);
      assert.equal(response.headers.get("cache-control"), "no-store");
      assert.equal(
        response.headers.get("www-authenticate"),
        `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource/mcp", scope="folioma:read folioma:write"`,
      );
    };
    try {
      await sql.query(
        "TRUNCATE users, integration_oauth_store, stock_prices, market_data_cache CASCADE",
      );
      await sql.query("UPDATE application_id_counters SET last_id=0");
      await sql.query(
        "GRANT ALL ON ALL TABLES IN SCHEMA public TO folioma_app",
      );
      const restrictedUrl = new URL(databaseUrl!);
      restrictedUrl.searchParams.set(
        "options",
        "-c role=folioma_app",
      );
      process.env.DATABASE_URL = restrictedUrl.href;
      await sql.query(
        "INSERT INTO users(id,email,tier) VALUES (1,'owner@example.test','paid'),(2,'other@example.test','paid')",
      );
      await sql.query(
        "INSERT INTO portfolios(id,user_id,name,is_active) VALUES (1,1,'Main',true),(2,2,'Private',true)",
      );
      const database = await import("../apps/backend/src/db/index.ts");
      closeDB = database.closeDB;
      const { createApp } = await import("../apps/backend/src/app.ts");
      const mountApp = () => {
        server.removeAllListeners("request");
        server.on("request", createApp());
      };
      t.beforeEach(mountApp);
      await t.test(
        "migration is repeatable, API secrets are hashed, read-only is default and management stays session-only",
        async () => {
          const migration = await readFile(
            new URL(
              "../apps/backend/drizzle/0017_integrations.sql",
              import.meta.url,
            ),
            "utf8",
          );
          await sql.query(migration);
          await sql.query(migration);
          const key: CreatedIntegrationKey = await json(
            await request("/api/integrations/keys", session(), "POST", {
              name: "Default",
            }),
            201,
          );
          assert.equal(key.credential.permission, "read");
          assert.ok(
            Math.abs(
              Date.parse(key.credential.expiresAt) - Date.now() - 90 * 86400000,
            ) < 5000,
          );
          const row = (
            await sql.query(
              "SELECT token_hash FROM integration_credentials WHERE credential_id=$1",
              [key.credential.id],
            )
          ).rows[0];
          assert.equal(
            row.token_hash,
            createHash("sha256").update(key.secret).digest("hex"),
          );
          const settings = await json(
            await request("/api/integrations", session()),
          );
          assert.ok(!JSON.stringify(settings).includes(key.secret));
          assert.equal(
            (await request("/api/integrations", key.secret)).status,
            401,
          );
          assert.equal(
            (await request("/api/stripe/create-checkout", key.secret, "POST"))
              .status,
            401,
          );
          assert.equal(
            (await request("/api/v1/portfolios", session())).status,
            401,
          );
          assert.equal(
            (
              await request(
                "/api/v1/portfolios",
                key.secret,
                "POST",
                { name: "Forbidden" },
                "read-denied",
              )
            ).status,
            403,
          );
          assert.equal(
            (await request("/api/v1/portfolios/2", key.secret)).status,
            404,
          );
          const listed = await json(
            await request("/api/v1/portfolios?limit=1", key.secret),
          );
          assert.equal(listed.items.length, 1);
          assert.equal(listed.items[0].id, "1");
          assert.equal(
            (await request("/api/v1/portfolios?limit=201", key.secret)).status,
            400,
          );
          assert.ok(
            (
              await json(await request("/api/integrations", session()))
            ).credentials.find(
              (item: { id: string }) => item.id === key.credential.id,
            ).lastUsedAt,
          );
          assert.equal(
            (
              await request(
                `/api/integrations/credentials/${key.credential.id}`,
                session(2),
                "DELETE",
              )
            ).status,
            404,
          );
          await json(
            await request(
              `/api/integrations/credentials/${key.credential.id}`,
              session(),
              "DELETE",
            ),
          );
          assert.equal(
            (await request("/api/v1/portfolios", key.secret)).status,
            401,
          );
        },
      );
      await t.test(
        "REST writes are atomic and idempotent across concurrent creation and complete asset workflows",
        async () => {
          const key = await newKey("read_write");
          const api = createIntegrationApiClient({
            baseUrl: `${origin}/api`,
            apiKey: key.secret,
          });
          assert.equal(
            (
              await request("/api/v1/portfolios", key.secret, "POST", {
                name: "Missing ID",
              })
            ).status,
            400,
          );
          const results = await Promise.all(
            Array.from({ length: 5 }, () =>
              api.createPortfolio("Analysis", "same-create"),
            ),
          );
          assert.equal(new Set(results.map((row) => row.id)).size, 1);
          const id = String(results[0].id);
          assert.equal(
            (
              await request(
                "/api/v1/portfolios",
                key.secret,
                "POST",
                { name: "Changed" },
                "same-create",
              )
            ).status,
            409,
          );
          await api.renamePortfolio(id, "Renamed", "rename");
          const holding = {
            code: "UNPRICED",
            shares: 2,
            costBasis: 100,
            costBasisCurrency: "EUR",
            assetType: "stock" as const,
          };
          const added = await Promise.all(
            Array.from({ length: 4 }, () =>
              api.addHolding(id, holding, "same-holding"),
            ),
          );
          assert.equal(new Set(added.map((row) => row.id)).size, 1);
          assert.equal((await api.listHoldings(id)).total, 1);
          assert.equal(
            (await api.getContributions(id)).items[0].amountStocks,
            200,
          );
          await Promise.all(
            Array.from({ length: 3 }, () =>
              api.updateHolding(id, added[0].id, { shares: 3 }, "same-update"),
            ),
          );
          assert.equal(
            (await api.getContributions(id)).items[0].amountStocks,
            300,
          );
          await api.setGoal(
            id,
            {
              monthlyContributionStocks: 400,
              monthlyContributionCrypto: 50,
              targetDate: "2030-01-01",
            },
            "goal",
          );
          assert.equal((await api.getGoal(id))?.monthlyContributionStocks, 400);
          for (const goal of [
            { monthlyContributionStocks: -1, monthlyContributionCrypto: 0 },
            {
              monthlyContributionStocks: 1,
              monthlyContributionCrypto: 0,
              targetDate: "2030-02-30",
            },
            {
              monthlyContributionStocks: 1,
              monthlyContributionCrypto: 0,
              annualRateOverrideStocks: -101,
            },
          ])
            assert.equal(
              (
                await request(
                  `/api/v1/portfolios/${id}/goal`,
                  key.secret,
                  "PUT",
                  goal,
                  randomBytes(8).toString("hex"),
                )
              ).status,
              400,
            );
          const manual = await api.addManualAsset(
            { name: "Épargne", kind: "savings", value: 500, currency: "EUR" },
            "asset",
          );
          await api.updateManualAsset(
            manual.id,
            { value: 700 },
            "asset-update",
          );
          assert.equal(
            (await api.listManualAssets()).items.find(
              (row) => row.id === manual.id,
            )?.value,
            700,
          );
          const other = await newKey("read_write", 2);
          assert.equal(
            (
              await request(
                `/api/v1/wealth/assets/${manual.id}`,
                other.secret,
                "PATCH",
                { value: 1 },
                "cross-user",
              )
            ).status,
            404,
          );
          assert.equal(
            (
              await request(
                `/api/v1/portfolios/${id}/holdings/${added[0].id}`,
                other.secret,
                "DELETE",
                undefined,
                "cross-holding",
              )
            ).status,
            404,
          );
          await api.removeManualAsset(manual.id, "asset-delete");
          await api.deleteGoal(id, "goal-delete");
          assert.equal(await api.getGoal(id), null);
          await api.removeHolding(id, added[0].id, "holding-delete");
          assert.equal((await api.listHoldings(id)).total, 0);
          await api.deletePortfolio(id, "portfolio-delete");
          assert.equal(
            (
              await request(
                "/api/v1/portfolios/1",
                key.secret,
                "DELETE",
                undefined,
                "last-portfolio",
              )
            ).status,
            409,
          );
          const activity = (
            await json(await request("/api/integrations", session()))
          ).activity;
          assert.equal(
            activity.filter(
              (row: { action: string; credentialName: string }) =>
                row.action === "add_holding" &&
                row.credentialName === key.credential.name,
            ).length,
            1,
          );
        },
      );
      await t.test(
        "expiry, revocation and database Premium downgrade take effect immediately",
        async () => {
          const key = await newKey();
          await sql.query(
            "UPDATE integration_credentials SET expires_at=now()-interval '1 second' WHERE credential_id=$1",
            [key.credential.id],
          );
          assert.equal(
            (await request("/api/v1/portfolios", key.secret)).status,
            401,
          );
          const active = await newKey("read_write");
          await sql.query("UPDATE users SET tier='free' WHERE id=1");
          try {
            assert.equal(
              (await request("/api/v1/portfolios", active.secret)).status,
              403,
            );
            assert.equal(
              (
                await request("/api/integrations/keys", session(), "POST", {
                  name: "New",
                })
              ).status,
              403,
            );
            assert.equal(
              (await json(await request("/api/integrations", session())))
                .premium,
              false,
            );
            await json(
              await request(
                `/api/integrations/credentials/${active.credential.id}`,
                session(),
                "DELETE",
              ),
            );
          } finally {
            await sql.query("UPDATE users SET tier='paid' WHERE id=1");
          }
        },
      );
      await t.test(
        "concurrent app/API creation, rollback and active/last portfolio deletion preserve invariants",
        async () => {
          const key = await newKey("read_write");
          const api = createIntegrationApiClient({
            baseUrl: `${origin}/api`,
            apiKey: key.secret,
          });
          const created = await Promise.all(
            Array.from({ length: 8 }, (_, i) =>
              i % 2
                ? api.createPortfolio(`Concurrent ${i}`, `concurrent-${i}`)
                : request("/api/portfolios", session(), "POST", {
                    name: `Concurrent ${i}`,
                  }).then((response) => json(response, 201)),
            ),
          );
          assert.equal(new Set(created.map((row) => row.id)).size, 8);
          const id = String(created[0].id);
          await sql.query(
            "ALTER TABLE integration_activity ADD CONSTRAINT integration_test_write_failure CHECK (action <> 'add_holding') NOT VALID",
          );
          try {
            assert.equal(
              (
                await request(
                  `/api/v1/portfolios/${id}/holdings`,
                  key.secret,
                  "POST",
                  { code: "ROLLBACK", shares: 1, costBasis: 10 },
                  "rollback",
                )
              ).status,
              500,
            );
            assert.equal((await api.listHoldings(id)).total, 0);
            assert.equal((await api.getContributions(id)).total, 0);
            assert.equal(
              (
                await sql.query(
                  "SELECT 1 FROM integration_operations WHERE credential_id=$1 AND request_key='rollback'",
                  [key.credential.id],
                )
              ).rowCount,
              0,
            );
          } finally {
            await sql.query(
              "ALTER TABLE integration_activity DROP CONSTRAINT integration_test_write_failure",
            );
          }
          await api.addHolding(
            id,
            { code: "ROLLBACK", shares: 1, costBasis: 10 },
            "rollback",
          );
          await json(
            await request(`/api/portfolios/${id}/active`, session(), "PUT"),
          );
          await api.deletePortfolio(id, "active-delete");
          assert.equal(
            (await api.listPortfolios()).items.find((row) => row.isActive)?.id,
            "1",
          );
          for (const row of created.slice(1))
            await api.deletePortfolio(String(row.id), `cleanup-${row.id}`);
          const last = await Promise.all([
            api.deletePortfolio("1", "last-one").catch((error) => error.status),
            request("/api/portfolios/1", session(), "DELETE").then(
              (response) => response.status,
            ),
          ]);
          assert.deepEqual(last, [409, 409]);
          const later = await api.createPortfolio(
            "Never reuse an ID",
            "after-deletion",
          );
          assert.ok(
            Number(later.id) >
              Math.max(...created.map((row) => Number(row.id))),
          );
          await api.deletePortfolio(later.id, "after-deletion-cleanup");
          assert.equal(
            (
              await sql.query(
                "SELECT has_sequence_privilege('folioma_app', 'integration_operations_id_seq', 'USAGE') AS allowed",
              )
            ).rows[0].allowed,
            false,
          );
        },
      );
      await t.test(
        "analytics retain unavailable positions, currencies, timestamps, history qualifications and a single wealth portfolio",
        async () => {
          const key = await newKey("read_write");
          const api = createIntegrationApiClient({
            baseUrl: `${origin}/api`,
            apiKey: key.secret,
          });
          const { marketStorage } = await import(
            "../apps/backend/src/services/market-data.service.ts"
          );
          const updatedAt = new Date().toISOString();
          const rates = { EUR: 1, USD: 2 };
          await marketStorage.set("exchange-rates:v2", {
            base: "EUR",
            rates,
            updatedAt,
            expiresAt: Date.now() + 3600000,
          });
          const quote = {
            name: "Test USD",
            symbol: "USDTEST",
            currency: "USD",
            today: { current: 100, open: 100, high: 100, low: 100, volume: 1 },
            previousClose: 100,
            change: { value: 0, percent: 0 },
            ticks: [],
            status: "fresh" as const,
            fetchedAt: updatedAt,
            quotedAt: updatedAt,
          };
          await marketStorage.set(quoteKey("USDTEST"), quote);
          const holding = await api.addHolding(
            "1",
            {
              code: "USDTEST",
              shares: 2,
              costBasis: 80,
              costBasisCurrency: "USD",
              assetType: "stock",
            },
            "analytics-holding",
          );
          const unavailable = await api.addHolding(
            "1",
            {
              code: "UNAVAILABLE",
              shares: 1,
              costBasis: 100,
              assetType: "stock",
            },
            "analytics-missing",
          );
          const other = await api.createPortfolio(
            "Excluded from default wealth",
            "analytics-other",
          );
          await api.addHolding(
            String(other.id),
            { code: "USDTEST", shares: 10, costBasis: 100, assetType: "stock" },
            "analytics-excluded",
          );
          const asset = await api.addManualAsset(
            { name: "Cash", kind: "cash", value: 500, currency: "EUR" },
            "analytics-asset",
          );
          const view = await api.getPortfolio("1");
          assert.equal(view.holdings.length, 2);
          assert.equal(view.stocks.length, 1);
          assert.equal(view.stocks[0].quoteFetchedAt, updatedAt);
          assert.equal(view.allocation.partial, true);
          assert.equal(view.allocation.totalValue, 100);
          assert.equal(
            view.allocation.positions.find(
              (row) => row.stock.id === unavailable.id,
            )?.value,
            null,
          );
          const expected = buildAllocationSummary(
            view.holdings,
            [enrichStock(holding, quote, undefined, rates)],
            createCurrencyState({ rates, status: "fresh", updatedAt }, "EUR"),
          );
          assert.deepEqual(
            view.allocation,
            JSON.parse(JSON.stringify(expected)),
          );
          const wealth = await api.getWealth();
          assert.equal(wealth.portfolio?.id, "1");
          assert.equal(wealth.summary.totalValue, 600);
          assert.equal(wealth.summary.partial, true);
          assert.equal(
            wealth.summary.positions.filter(
              (row) => row.source.type === "manual",
            ).length,
            1,
          );
          assert.deepEqual(
            wealth.summary,
            JSON.parse(
              JSON.stringify(
                buildWealthSummary(
                  {
                    portfolios: [
                      { id: "1", name: "Main", stocks: view.holdings },
                    ],
                    manualAssets: [asset],
                  },
                  [enrichStock(holding, quote, undefined, rates)],
                  createCurrencyState(
                    { rates, status: "fresh", updatedAt },
                    "EUR",
                  ),
                ),
              ),
            ),
          );
          assert.equal(
            (await api.getWealth({ portfolioId: String(other.id) })).summary
              .totalValue,
            1000,
          );
          assert.equal(
            (await api.getPortfolio("1", { currency: "USD" })).allocation
              .totalValue,
            200,
          );
          assert.equal(
            (await request("/api/v1/wealth?portfolioId=2", key.secret)).status,
            404,
          );
          const today = new Date().toISOString().slice(0, 10);
          await sql.query(
            "INSERT INTO portfolio_snapshots(id,portfolio_id,date,total_value,total_cost,gain_loss_pct,calculation_version) VALUES (9100,1,'2020-01-01',5,4,25,1),(9101,1,$1,100,80,25,2)",
            [today],
          );
          assert.deepEqual((await api.getHistory("1")).dates, [today]);
          const legacy = await api.getHistory("1", {
            from: "2020-01-01",
            to: "2020-01-02",
          });
          assert.deepEqual(legacy.dates, ["2020-01-01"]);
          assert.ok(legacy.notices.length);
          assert.equal(
            (
              await request(
                "/api/v1/portfolios/1/history?from=2030-01-01&to=2020-01-01",
                key.secret,
              )
            ).status,
            400,
          );
          assert.ok((await api.getDividends("1")).coverage);
          await api.removeHolding("1", holding.id, "analytics-clean1");
          await api.removeHolding("1", unavailable.id, "analytics-clean2");
          await api.removeManualAsset(asset.id, "analytics-clean3");
          await api.deletePortfolio(String(other.id), "analytics-clean4");
        },
      );
      await t.test(
        "OAuth discovery, browser sign-in, consent, PKCE, code reuse and refresh rotation",
        async () => {
          const metadata = await json(
            await fetch(`${origin}/oauth/.well-known/openid-configuration`),
          );
          assert.equal(metadata.issuer, `${origin}/oauth`);
          assert.deepEqual(metadata.code_challenge_methods_supported, ["S256"]);
          for (const path of [
            "/.well-known/oauth-authorization-server/oauth",
            "/.well-known/oauth-authorization-server",
          ])
            assert.equal(
              (await json(await fetch(origin + path))).token_endpoint,
              `${origin}/oauth/token`,
            );
          for (const path of [
            "/.well-known/oauth-protected-resource",
            "/.well-known/oauth-protected-resource/mcp",
          ])
            assert.deepEqual(await json(await fetch(origin + path)), {
              resource,
              authorization_servers: [`${origin}/oauth`],
              scopes_supported: ["folioma:read", "folioma:write"],
              bearer_methods_supported: ["header"],
            });
          const preflight = await fetch(`${origin}/oauth/interaction/example`, {
            method: "OPTIONS",
            headers: {
              Origin: process.env.SITE_URL!,
              "Access-Control-Request-Headers": "authorization,content-type",
              "Access-Control-Request-Method": "POST",
            },
          });
          assert.equal(
            preflight.headers.get("access-control-allow-credentials"),
            "true",
          );
          assert.equal(
            preflight.headers.get("access-control-allow-origin"),
            process.env.SITE_URL,
          );
          const registered = await client();
          assert.equal(
            (await authorize(registered, "read", false)).error,
            "access_denied",
          );
          const approved = await authorize(registered);
          const tokens = await json(await exchange(approved));
          assert.equal(tokens.expires_in, 900);
          assert.ok(tokens.refresh_token);
          assert.equal(tokens.scope, "folioma:read");
          assert.equal((await exchange(approved)).status, 400);
          // Code replay revokes its grant, so use a fresh connection for rotation.
          const fresh = await connection();
          const refreshBody = {
            grant_type: "refresh_token",
            refresh_token: fresh.refresh_token,
            client_id: fresh.clientId,
            resource,
          };
          assert.equal(
            (
              await tokenRequest({
                ...refreshBody,
                scope: "folioma:read folioma:write",
              })
            ).status,
            400,
          );
          const rotated = await json(await tokenRequest(refreshBody));
          assert.notEqual(rotated.refresh_token, fresh.refresh_token);
          assert.equal((await tokenRequest(refreshBody)).status, 400);
          assert.equal(
            (
              await tokenRequest({
                ...refreshBody,
                refresh_token: rotated.refresh_token,
              })
            ).status,
            400,
          );
          const wrongVerifier = await authorize(registered);
          assert.equal(
            (
              await exchange(wrongVerifier, {
                code_verifier: randomBytes(48).toString("base64url"),
              })
            ).status,
            400,
          );
          const concurrentCode = await authorize(registered);
          const duplicateExchanges = await Promise.all([
            exchange(concurrentCode),
            exchange(concurrentCode),
          ]);
          assert.equal(
            duplicateExchanges.filter((response) => response.status === 200)
              .length,
            1,
          );
          const wrongResource = await authorize(registered);
          assert.equal(
            (
              await exchange(wrongResource, {
                resource: "https://other.example.test/mcp",
              })
            ).status,
            400,
          );
          const invalidRedirect = await fetch(
            `${origin}/oauth/auth?${new URLSearchParams({ client_id: registered.client_id, response_type: "code", scope: "folioma:read", redirect_uri: "https://evil.example.test/callback" })}`,
            { redirect: "manual" },
          );
          assert.equal(invalidRedirect.status, 400);
          assert.equal(invalidRedirect.headers.get("location"), null);
          const missingPKCE = await fetch(
            `${origin}/oauth/auth?${new URLSearchParams({ client_id: registered.client_id, response_type: "code", scope: "folioma:read", resource, redirect_uri: "https://client.example.test/callback" })}`,
            { redirect: "manual" },
          );
          assert.equal(
            new URL(missingPKCE.headers.get("location")!).searchParams.get(
              "error",
            ),
            "invalid_request",
          );
        },
      );
      await t.test(
        "MCP exposes permission-specific tools and executes writes with the same idempotency contract",
        async () => {
          const readonly = await connection();
          const sdk = await mcp(readonly.access_token);
          try {
            const tools = await sdk.listTools();
            assert.ok(
              tools.tools.some((tool) => tool.name === "get_portfolio"),
            );
            assert.ok(!tools.tools.some((tool) => tool.name === "add_holding"));
            assert.equal(
              (await sdk.callTool({ name: "list_portfolios", arguments: {} }))
                .isError,
              undefined,
            );
            assert.equal(
              (
                await sdk.callTool({
                  name: "get_portfolio",
                  arguments: { portfolioId: 2 },
                })
              ).isError,
              true,
            );
            await assert.rejects(() =>
              sdk.callTool({
                name: "create_portfolio",
                arguments: {
                  requestId: "forbidden",
                  input: { name: "Forbidden" },
                },
              }),
            );
          } finally {
            await sdk.close();
          }
          const writable = await connection("read_write");
          const writer = await mcp(writable.access_token);
          try {
            assert.ok(
              (await writer.listTools()).tools.some(
                (tool) => tool.name === "add_holding",
              ),
            );
            const args = {
              name: "create_portfolio",
              arguments: {
                requestId: "mcp-create",
                input: { name: "MCP test" },
              },
            };
            const first = await writer.callTool(args);
            assert.ok(!first.isError);
            const repeated = await writer.callTool(args);
            assert.deepEqual(
              repeated.structuredContent,
              first.structuredContent,
            );
            const output = first.structuredContent as {
              result: { id: string };
            };
            const portfolioId = output.result.id;
            const call = (name: string, input: unknown) =>
              writer.callTool({
                name,
                arguments: { requestId: `mcp-${name}`, input },
              });
            const holdingResult = await call("add_holding", {
              portfolioId,
              code: "MCP",
              shares: 1,
              costBasis: 10,
            });
            assert.ok(!holdingResult.isError);
            const holdingId = (
              holdingResult.structuredContent as { result: { id: string } }
            ).result.id;
            assert.ok(
              !(
                await call("update_holding", {
                  portfolioId,
                  holdingId,
                  changes: { shares: 2 },
                })
              ).isError,
            );
            assert.ok(
              !(
                await call("set_goal", {
                  portfolioId,
                  goal: {
                    monthlyContributionStocks: 100,
                    monthlyContributionCrypto: 0,
                  },
                })
              ).isError,
            );
            const assetResult = await call("create_manual_asset", {
              name: "MCP cash",
              kind: "cash",
              value: 20,
              currency: "EUR",
            });
            assert.ok(!assetResult.isError);
            const assetId = (
              assetResult.structuredContent as { result: { id: string } }
            ).result.id;
            assert.ok(
              !(
                await call("update_manual_asset", {
                  assetId,
                  changes: { value: 30 },
                })
              ).isError,
            );
            assert.ok(
              !(await call("delete_manual_asset", { assetId })).isError,
            );
            assert.ok(!(await call("delete_goal", { portfolioId })).isError);
            assert.ok(
              !(await call("remove_holding", { portfolioId, holdingId }))
                .isError,
            );
            assert.ok(
              !(await call("delete_portfolio", { portfolioId })).isError,
            );
          } finally {
            await writer.close();
          }
          const credentials = (
            await json(await request("/api/integrations", session()))
          ).credentials;
          const latest = credentials.find(
            (row: { kind: string; permission: string }) =>
              row.kind === "oauth" && row.permission === "read_write",
          );
          await json(
            await request(
              `/api/integrations/credentials/${latest.id}`,
              session(),
              "DELETE",
            ),
          );
          assert.equal(
            (await request("/mcp", writable.access_token, "POST", {})).status,
            401,
          );
        },
      );
      await t.test(
        "existing API keys initialize MCP, enforce permissions and isolation, and share REST idempotency",
        async () => {
          const readonly = await newKey();
          const sdk = await mcp(readonly.secret);
          try {
            const tools = await sdk.listTools();
            assert.ok(tools.tools.some((tool) => tool.name === "get_portfolio"));
            assert.ok(tools.tools.every((tool) => tool.annotations?.readOnlyHint));
            assert.deepEqual(tools.tools[0]._meta?.securitySchemes, [
              { type: "oauth2", scopes: ["folioma:read"] },
            ]);
            const listed = await sdk.callTool({
              name: "list_portfolios",
              arguments: {},
            });
            assert.ok(!listed.isError);
            const rest = await json(
              await request("/api/v1/portfolios", readonly.secret),
            );
            assert.deepEqual(listed.structuredContent, { result: rest });
            assert.ok(rest.items.every((item: { id: string }) => item.id !== "2"));
            const foreign = await sdk.callTool({
              name: "get_portfolio",
              arguments: { portfolioId: 2 },
            });
            assert.equal(foreign.isError, true);
            assert.match(
              JSON.stringify(foreign.content),
              /Portefeuille introuvable/,
            );
            const before = (
              await sql.query("SELECT * FROM portfolios ORDER BY id")
            ).rows;
            await assert.rejects(() =>
              sdk.callTool({
                name: "create_portfolio",
                arguments: {
                  requestId: "key-read-denied",
                  input: { name: "Forbidden" },
                },
              }),
            );
            assert.deepEqual(
              (await sql.query("SELECT * FROM portfolios ORDER BY id")).rows,
              before,
            );
          } finally {
            await sdk.close();
          }

          const writable = await newKey("read_write");
          const writer = await mcp(writable.secret);
          try {
            const tools = await writer.listTools();
            const createTool = tools.tools.find(
              (tool) => tool.name === "create_portfolio",
            );
            assert.ok(createTool);
            assert.deepEqual(createTool._meta?.securitySchemes, [
              { type: "oauth2", scopes: ["folioma:read", "folioma:write"] },
            ]);
            const args = {
              name: "create_portfolio",
              arguments: {
                requestId: "key-mcp-create",
                input: { name: "API key MCP test" },
              },
            };
            const first = await writer.callTool(args);
            assert.ok(!first.isError);
            assert.deepEqual(
              (await writer.callTool(args)).structuredContent,
              first.structuredContent,
            );
            const rest = await json(
              await request(
                "/api/v1/portfolios",
                writable.secret,
                "POST",
                args.arguments.input,
                args.arguments.requestId,
              ),
              201,
            );
            assert.deepEqual(first.structuredContent, { result: rest });
            assert.equal(
              (await sql.query(
                "SELECT count(*)::int AS count FROM portfolios WHERE user_id=1 AND name=$1",
                [args.arguments.input.name],
              )).rows[0].count,
              1,
            );

            const before = (
              await sql.query("SELECT * FROM portfolios WHERE id=2")
            ).rows;
            const forbidden = await writer.callTool({
              name: "rename_portfolio",
              arguments: {
                requestId: "key-foreign-write",
                input: { portfolioId: 2, name: "Forbidden" },
              },
            });
            assert.equal(forbidden.isError, true);
            assert.match(
              JSON.stringify(forbidden.content),
              /Portefeuille introuvable/,
            );
            assert.deepEqual(
              (await sql.query("SELECT * FROM portfolios WHERE id=2")).rows,
              before,
            );
            assert.ok(!(
              await writer.callTool({
                name: "delete_portfolio",
                arguments: {
                  requestId: "key-mcp-cleanup",
                  input: { portfolioId: rest.id },
                },
              })
            ).isError);

            await json(
              await request(
                `/api/integrations/credentials/${writable.credential.id}`,
                session(),
                "DELETE",
              ),
            );
            assertMcpAuthError(await mcpPing(writable.secret));
            await assert.rejects(() => writer.listTools());
            assert.equal(
              (await request("/api/v1/portfolios", writable.secret)).status,
              401,
            );
          } finally {
            await writer.close();
          }
        },
      );
      await t.test(
        "MCP rejects missing, malformed, unknown and expired keys and immediately enforces Premium changes",
        async () => {
          for (const bearer of [
            undefined,
            "",
            "folioma_malformed",
            `folioma_${"0".repeat(64)}`,
            "invalid-oauth-test-token",
            session(),
          ])
            assertMcpAuthError(await mcpPing(bearer));

          const key = await newKey();
          const sdk = await mcp(key.secret);
          try {
            await sql.query("UPDATE users SET tier='free' WHERE id=1");
            try {
              assertMcpAuthError(await mcpPing(key.secret), 403);
              await assert.rejects(() => sdk.listTools());
            } finally {
              await sql.query("UPDATE users SET tier='paid' WHERE id=1");
            }
            assert.ok((await sdk.listTools()).tools.length);
            await sql.query(
              "UPDATE integration_credentials SET expires_at=now()-interval '1 second' WHERE credential_id=$1",
              [key.credential.id],
            );
            assertMcpAuthError(await mcpPing(key.secret));
            await assert.rejects(() => sdk.listTools());
          } finally {
            await sdk.close();
          }
        },
      );
      await t.test(
        "MCP API keys work without an OAuth provider and key failures do not fall back to OAuth",
        async () => {
          const { config } = await import("../apps/backend/src/config.ts");
          const oauthConfig = {
            OAUTH_JWKS: config.OAUTH_JWKS,
            OAUTH_COOKIE_KEYS: config.OAUTH_COOKIE_KEYS,
          };
          try {
            config.OAUTH_JWKS = undefined;
            config.OAUTH_COOKIE_KEYS = undefined;
            mountApp();
            const key = await newKey();
            const sdk = await mcp(key.secret);
            try {
              assert.ok((await sdk.listTools()).tools.length);
              assert.ok(!(
                await sdk.callTool({ name: "list_portfolios", arguments: {} })
              ).isError);
            } finally {
              await sdk.close();
            }
            assertMcpAuthError(await mcpPing("folioma_malformed"));
            assertMcpAuthError(await mcpPing(`folioma_${"0".repeat(64)}`));
            assertMcpAuthError(await mcpPing("invalid-oauth-test-token"), 503);
          } finally {
            Object.assign(config, oauthConfig);
          }
        },
      );
      await t.test(
        "consent cannot grant an unrequested permission and actual Folioma login issues the app session",
        async () => {
          const bcrypt = await import("bcryptjs");
          await sql.query("UPDATE users SET password_hash=$1 WHERE id=1", [
            await bcrypt.hash("test-only-password", 4),
          ]);
          const login = await json(
            await request("/api/auth/login", "", "POST", {
              email: "owner@example.test",
              password: "test-only-password",
            }),
          );
          assert.ok(login.accessToken);
          assert.equal(
            (await request("/api/integrations", login.accessToken)).status,
            200,
          );
          const registered = await client();
          await assert.rejects(
            authorize(registered, "read_write", true, "folioma:read"),
            /400/,
          );
        },
      );
      await t.test(
        "2025 MCP clients, OAuth downgrade/expiry/revocation and reconnecting with changed permissions",
        async () => {
          const registered = await client();
          const read = await json(
            await exchange(await authorize(registered, "read")),
          );
          assert.equal(read.scope, "folioma:read");
          const legacy = async (
            version: string,
            method: string,
            params: unknown,
          ) => {
            const response = await fetch(resource, {
              method: "POST",
              headers: {
                Authorization: `Bearer ${read.access_token}`,
                "Content-Type": "application/json",
                Accept: "application/json, text/event-stream",
                "MCP-Protocol-Version": version,
              },
              body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
            });
            assert.equal(response.status, 200, await response.clone().text());
            const body = await response.text();
            return JSON.parse(
              body.startsWith("event:")
                ? body
                    .split("\n")
                    .find((line) => line.startsWith("data:"))!
                    .slice(5)
                : body,
            );
          };
          for (const version of ["2025-03-26", "2025-06-18", "2025-11-25"]) {
            assert.equal(
              (
                await legacy(version, "initialize", {
                  protocolVersion: version,
                  capabilities: {},
                  clientInfo: { name: "legacy-test", version: "1" },
                })
              ).result.protocolVersion,
              version,
            );
            assert.ok(
              (await legacy(version, "tools/list", {})).result.tools.every(
                (tool: { annotations: { readOnlyHint: boolean } }) =>
                  tool.annotations.readOnlyHint,
              ),
            );
          }
          const write = await json(
            await exchange(await authorize(registered, "read_write")),
          );
          assert.equal(write.scope, "folioma:read folioma:write");
          assert.equal(
            (await request("/mcp", read.access_token, "POST", {})).status,
            401,
          );
          assert.equal(
            (await request("/api/integrations", write.access_token)).status,
            401,
          );
          const reconnected = await json(
            await exchange(
              await authorize(
                registered,
                "read",
                true,
                "openid offline_access folioma:read folioma:write",
              ),
            ),
          );
          assert.ok(reconnected.id_token);
          assert.ok(!reconnected.scope.split(" ").includes("folioma:write"));
          assert.equal(
            (await request("/mcp", write.access_token, "POST", {})).status,
            401,
          );
          const challenge = await fetch(resource);
          assertMcpAuthError(challenge);
          await sql.query("UPDATE users SET tier='free' WHERE id=1");
          try {
            assert.equal(
              (await request("/mcp", reconnected.access_token, "POST", {}))
                .status,
              403,
            );
            assert.equal(
              (
                await tokenRequest({
                  grant_type: "refresh_token",
                  refresh_token: reconnected.refresh_token,
                  client_id: registered.client_id,
                  resource,
                })
              ).status,
              400,
            );
          } finally {
            await sql.query("UPDATE users SET tier='paid' WHERE id=1");
          }
          const revoke = await fetch(`${origin}/oauth/token/revocation`, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
              token: reconnected.refresh_token,
              token_type_hint: "refresh_token",
              client_id: registered.client_id,
            }),
          });
          assert.equal(revoke.status, 200);
          assert.equal(
            (await request("/mcp", reconnected.access_token, "POST", {}))
              .status,
            401,
          );
          const expiredToken = await connection();
          await sql.query(
            "UPDATE integration_oauth_store SET expires_at=now()-interval '1 second' WHERE model='AccessToken'",
          );
          assert.equal(
            (await request("/mcp", expiredToken.access_token, "POST", {}))
              .status,
            401,
          );
          const active = await connection();
          await sql.query(
            "UPDATE integration_credentials SET expires_at=now()-interval '1 second' WHERE kind='oauth' AND revoked_at IS NULL",
          );
          assert.equal(
            (await request("/mcp", active.access_token, "POST", {})).status,
            401,
          );
        },
      );
      await t.test(
        "API key rate limits are shared between REST and MCP",
        async () => {
          const key = await newKey();
          for (let i = 0; i < 30; i++) {
            assert.equal(
              (await request("/api/v1/portfolios", key.secret)).status,
              200,
            );
            assert.equal((await mcpPing(key.secret)).status, 200);
          }
          for (const response of [
            await request("/api/v1/portfolios", key.secret),
            await mcpPing(key.secret),
          ]) {
            assert.equal(response.status, 429);
            assert.ok(response.headers.get("retry-after"));
            assert.match((await response.json()).error, /60 appels/);
          }
          const fresh = await newKey();
          assert.equal((await mcpPing(fresh.secret)).status, 200);
        },
      );
      await t.test(
        "account rate limits are shared across API keys, OAuth and both transports but isolate users",
        async () => {
          const [restKey, mcpKey, otherUserKey] = await Promise.all([
            newKey(),
            newKey(),
            newKey("read", 2),
          ]);
          const oauth = await connection();
          for (let i = 0; i < 40; i++) {
            assert.equal(
              (await request("/api/v1/portfolios", restKey.secret)).status,
              200,
            );
            assert.equal((await mcpPing(mcpKey.secret)).status, 200);
            assert.equal((await mcpPing(oauth.access_token)).status, 200);
          }
          for (const response of [
            await request("/api/v1/portfolios", restKey.secret),
            await mcpPing(mcpKey.secret),
            await mcpPing(oauth.access_token),
          ]) {
            assert.equal(response.status, 429);
            assert.ok(response.headers.get("retry-after"));
            assert.match((await response.json()).error, /120 appels/);
          }
          assert.equal((await mcpPing(otherUserKey.secret)).status, 200);
          assert.equal(
            (await request("/api/v1/portfolios", otherUserKey.secret)).status,
            200,
          );
        },
      );
    } finally {
      globalThis.fetch = realFetch;
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await closeDB?.();
      await sql.end();
    }
  },
);
