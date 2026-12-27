import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import pg from "pg";
import jwt from "jsonwebtoken";
import Stripe from "stripe";
import {
  analyticsPage,
  anonymousAnalyticsPage,
  campaignAttribution,
  currentAttribution,
  parisDay,
} from "@folioma/core";
import type {
  AnalyticsConsent,
  AnalyticsContext,
  AnalyticsOverview,
} from "@folioma/shared-types";

test("attribution keeps the last non-direct click for seven days and strips unrelated URL data", () => {
  const now = Date.parse("2026-10-23T12:00:00Z");
  const first = campaignAttribution(
    "https://folioma.com/fr?utm_source=ig&utm_campaign=Automne&campaign_id=123&fbclid=real-click&token=secret",
    "",
    undefined,
    now,
  )!;
  assert.equal(first.source, "ig");
  assert.equal(first.campaignId, "123");
  assert.ok(!JSON.stringify(first).includes("secret"));
  assert.deepEqual(
    campaignAttribution(
      "https://app.folioma.com/register",
      "https://folioma.com/fr",
      first,
      now + 1000,
    ),
    first,
  );
  assert.equal(currentAttribution(first, now + 7 * 86400000), undefined);
  assert.equal(
    currentAttribution(
      { ...first, capturedAt: new Date(now + 1).toISOString() },
      now,
    ),
    undefined,
  );
  assert.equal(analyticsPage("/share?token=secret"), "/share");
  assert.equal(analyticsPage("/admin/analytics"), null);
  assert.equal(analyticsPage("/admin/users?userId=2&q=private@example.test"), null);
  assert.equal(analyticsPage("/connect?request=secret"), null);
  assert.equal(anonymousAnalyticsPage("/connect/?request=secret#private"), "/connect");
  assert.equal(anonymousAnalyticsPage("/admin/analytics"), null);
  assert.equal(anonymousAnalyticsPage("/admin/users?userId=2&q=private@example.test"), null);
  assert.equal(
    campaignAttribution("https://folioma.com/fr?fbclid=x", "", undefined, now)
      ?.campaign,
    undefined,
  );
  assert.equal(parisDay(new Date("2026-10-24T22:30:00Z")), "2026-10-25");
  assert.equal(parisDay(new Date("2026-10-25T23:30:00Z")), "2026-10-26");
});

const databaseUrl = process.env.FOLIOMA_TEST_DATABASE_URL;
test(
  "analytics uses real accounts, isolated PostgreSQL and mocked Meta/Stripe delivery",
  { skip: !databaseUrl },
  async (t) => {
    const target = new URL(databaseUrl!);
    assert.ok(
      ["localhost", "127.0.0.1"].includes(target.hostname) &&
        target.pathname === "/folioma_test",
    );
    Object.assign(process.env, {
      DATABASE_URL: databaseUrl,
      JWT_SECRET: "analytics-test-secret",
      BILLING_ENABLED: "true",
      STRIPE_SECRET_KEY: "sk_test_fixture",
      STRIPE_WEBHOOK_SECRET: "whsec_analytics_fixture",
      ADMIN_EMAILS: "owner@example.test",
      ANALYTICS_ENABLED: "true",
      ANALYTICS_ORIGINS: "https://folioma.com,https://app.folioma.com",
      CORS_ORIGIN: "https://app.folioma.com",
      FOLIOMA_META_ENABLED: "true",
      META_PIXEL_ID: "fixture-pixel",
      META_ACCESS_TOKEN: "fixture-only",
      META_TEST_EVENT_CODE: "TEST_FIXTURE",
      OAUTH_JWKS: "",
      OAUTH_COOKIE_KEYS: "",
    });
    const sql = new pg.Pool({ connectionString: databaseUrl });
    await sql.query("TRUNCATE users,analytics_consents,analytics_page_views CASCADE");
    await sql.query(
      "UPDATE analytics_settings SET started_at=now()-interval '30 days'",
    );
    await sql.query(
      "GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO folioma_app",
    );
    const appDatabase = new URL(databaseUrl!);
    appDatabase.searchParams.set("options", "-c role=folioma_app");
    process.env.DATABASE_URL = appDatabase.href;
    assert.equal(
      (
        await sql.query(
          "SELECT has_sequence_privilege('folioma_app','analytics_events_id_seq','USAGE') AS allowed",
        )
      ).rows[0].allowed,
      false,
    );
    const { createApp } = await import("../apps/backend/src/app.ts");
    const { closeDB } = await import("../apps/backend/src/db/index.ts");
    const { analyticsOverview } = await import(
      "../apps/backend/src/services/analytics-report.service.ts"
    );
    const { deliverMetaConversions, cleanupAnalytics } = await import(
      "../apps/backend/src/jobs/analytics.job.ts"
    );
    const { config } = await import("../apps/backend/src/config.ts");
    const server = createServer(createApp()).listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const address = server.address();
    assert.ok(address && typeof address === "object");
    const base = `http://127.0.0.1:${address.port}`;
    const realFetch = globalThis.fetch;
    const metaEvents: Array<{
      event_id: string;
      event_name: string;
      user_data: Record<string, unknown>;
      custom_data?: { value: number; currency: string };
    }> = [];
    let googleEmail = "google@example.test";
    let metaFailure = false;
    globalThis.fetch = async (input, init) => {
      const url = String(input);
      if (url.startsWith(base)) return realFetch(input, init);
      if (url.startsWith("https://oauth2.googleapis.com/tokeninfo"))
        return Response.json({ sub: googleEmail, email: googleEmail });
      if (url.startsWith("https://graph.facebook.com/")) {
        const body = JSON.parse(String(init?.body));
        assert.equal(body.test_event_code, "TEST_FIXTURE");
        metaEvents.push(body.data[0]);
        if (metaFailure) {
          metaFailure = false;
          return Response.json(
            { error: { is_transient: true } },
            { status: 500 },
          );
        }
        return Response.json({ events_received: 1 });
      }
      throw new Error(`Unexpected network destination: ${new URL(url).origin}`);
    };
    const request = (
      path: string,
      body?: unknown,
      token?: string,
      origin = "https://app.folioma.com",
    ) =>
      fetch(base + path, {
        method: body === undefined ? "GET" : "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: origin,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    const json = async (response: Response, status = 200) => {
      assert.equal(response.status, status, await response.clone().text());
      return response.json();
    };
    const count = async (table: string, where = "true") =>
      Number(
        (await sql.query(`SELECT count(*) AS n FROM ${table} WHERE ${where}`))
          .rows[0].n,
      );
    const consent = async (a = true, m = true): Promise<AnalyticsConsent> =>
      json(
        await request("/api/analytics/consent", { analytics: a, marketing: m }),
      );
    const signup = async (email: string, analytics?: AnalyticsContext) =>
      json(
        await request("/api/auth/register", {
          email,
          password: "correct-password",
          deviceLabel: "web",
          analytics,
        }),
        201,
      );
    const visit = async (
      c: AnalyticsConsent,
      attribution?: AnalyticsContext["attribution"],
      token?: string,
    ) => {
      const event = {
        consentToken: c.token,
        eventId: randomUUID(),
        sessionId: randomUUID(),
        surface: "site",
        name: "page_view",
        page: "/fr",
        attribution,
      };
      assert.equal(
        (await request("/api/analytics/events", event, token)).status,
        204,
      );
      return event;
    };
    const stripe = new Stripe("sk_test_fixture");
    const webhook = async (type: string, object: unknown) => {
      const payload = JSON.stringify({
        id: `evt_${randomUUID()}`,
        type,
        data: { object },
      });
      const signature = stripe.webhooks.generateTestHeaderString({
        payload,
        secret: process.env.STRIPE_WEBHOOK_SECRET!,
      });
      return json(
        await fetch(base + "/api/stripe/webhook", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "stripe-signature": signature,
          },
          body: payload,
        }),
      );
    };
    let approved: AnalyticsConsent;
    let context: AnalyticsContext;
    let user: { user: { id: number; email: string }; accessToken: string };
    let adminToken: string;
    try {
      await t.test("anonymous counting aggregates without consent, preserves privacy and handles concurrent views", async () => {
        const startedAt = (await sql.query("SELECT page_views_started_at FROM analytics_settings WHERE id=1")).rows[0].page_views_started_at;
        await sql.query(await readFile(new URL("../apps/backend/drizzle/0019_anonymous_page_views.sql", import.meta.url), "utf8"));
        await sql.query(await readFile(new URL("../apps/backend/drizzle/0020_analytics_cta_label.sql", import.meta.url), "utf8"));
        assert.deepEqual((await sql.query("SELECT page_views_started_at FROM analytics_settings WHERE id=1")).rows[0].page_views_started_at, startedAt);
        const input = { surface: "site", page: "/fr" };
        assert.equal((await request("/api/analytics/page-views", input, undefined, "https://evil.example")).status, 403);
        for (const extra of [
          { userId: 1 }, { consentToken: "private" }, { sessionId: randomUUID() },
          { ip: "192.0.2.1" }, { userAgent: "private" }, { attribution: { source: "private" } },
        ]) {
          assert.equal((await request("/api/analytics/page-views", { ...input, ...extra })).status, 400);
        }
        for (const page of ["/admin/analytics", "/fr?token=secret", "/connect?request=secret", "/unknown"]) {
          assert.equal((await request("/api/analytics/page-views", { ...input, page })).status, 400);
        }
        const first = await request("/api/analytics/page-views", input);
        assert.equal(first.status, 204);
        assert.equal(first.headers.get("set-cookie"), null);
        const concurrent = await Promise.all(Array.from({ length: 15 }, () => request("/api/analytics/page-views", input)));
        assert.ok(concurrent.every((response) => response.status === 204));
        assert.equal((await request("/api/analytics/page-views", { surface: "web", page: "/login" })).status, 204);
        assert.equal((await request("/api/analytics/page-views", { surface: "web", page: "/connect" })).status, 204);
        const counters = (await sql.query("SELECT * FROM analytics_page_views ORDER BY surface,page")).rows;
        assert.deepEqual(counters.map(({ surface, page, page_views }) => ({ surface, page, page_views })), [
          { surface: "site", page: "/fr", page_views: 16 },
          { surface: "web", page: "/connect", page_views: 1 },
          { surface: "web", page: "/login", page_views: 1 },
        ]);
        assert.deepEqual(Object.keys(counters[0]).sort(), ["day", "page", "page_views", "surface"]);
        assert.equal(await count("analytics_consents"), 0);
        assert.equal(await count("analytics_events"), 0);
        assert.equal(await count("analytics_meta_outbox"), 0);
        const report = await analyticsOverview(1);
        assert.equal(report.totals.pageViews, 18);
        assert.equal(report.daily[0].pageViews, 18);
        assert.equal(report.totals.visitors, 0);
        assert.equal(report.totals.activeUsers, 0);
        assert.equal(report.pageViewsStartedAt, new Date(startedAt).toISOString());

        await sql.query("TRUNCATE analytics_page_views");
        await sql.query("INSERT INTO analytics_page_views (day,surface,page,page_views) VALUES ('2026-10-25','site','/fr',7),('2026-10-26','web','/login',11)");
        assert.equal((await analyticsOverview(1, new Date("2026-10-25T22:30:00Z"))).totals.pageViews, 7);
        assert.equal((await analyticsOverview(1, new Date("2026-10-25T23:30:00Z"))).totals.pageViews, 11);
        await sql.query("INSERT INTO analytics_page_views (day,surface,page,page_views) VALUES ((now() AT TIME ZONE 'Europe/Paris')::date-90,'web','/account',3),((now() AT TIME ZONE 'Europe/Paris')::date-89,'web','/account',5)");
        await cleanupAnalytics();
        assert.equal(await count("analytics_page_views", "page='/account'"), 1);
        assert.equal((await sql.query("SELECT page_views FROM analytics_page_views WHERE page='/account'")).rows[0].page_views, 5);
        config.ANALYTICS_ENABLED = false;
        try {
          assert.equal((await request("/api/analytics/page-views", input)).status, 503);
        } finally {
          config.ANALYTICS_ENABLED = true;
        }
      });
      await t.test(
        "collection enforces origins, consent and a closed set of browser events",
        async () => {
          const siteConsent = await request(
            "/api/analytics/consent",
            { analytics: false, marketing: false },
            undefined,
            "https://folioma.com",
          );
          assert.equal(siteConsent.status, 200);
          assert.equal(
            siteConsent.headers.get("access-control-allow-origin"),
            "https://folioma.com",
          );
          const denied = await consent(false, false);
          assert.equal(
            (await request("/api/auth/me", undefined, denied.token)).status,
            401,
          );
          await visit(denied);
          assert.equal(await count("analytics_events"), 0);
          assert.equal(
            (
              await request(
                "/api/analytics/consent",
                { analytics: true, marketing: true },
                undefined,
                "https://evil.test",
              )
            ).status,
            403,
          );
          const event = await visit(await consent(true, false));
          assert.equal(
            (
              await request("/api/analytics/events", {
                ...event,
                name: "CompleteRegistration",
              })
            ).status,
            400,
          );
          assert.equal(
            (
              await request("/api/analytics/events", {
                ...event,
                page: "/share?token=secret",
              })
            ).status,
            400,
          );
          assert.equal(
            (
              await request("/api/analytics/events", {
                ...event,
                email: "private@example.test",
              })
            ).status,
            400,
          );
          assert.equal(
            (await request("/api/analytics/events", event)).status,
            204,
          );
          const click = { ...event, eventId: randomUUID(), name: "app_clicked" };
          assert.equal(
            (await request("/api/analytics/events", { ...click, label: "hero" }))
              .status,
            204,
          );
          assert.equal(
            (await request("/api/analytics/events", { ...click, label: "bogus" }))
              .status,
            400,
          );
          assert.equal(
            (await request("/api/analytics/events", { ...event, label: "hero" }))
              .status,
            400,
          );
          assert.equal(await count("analytics_events", "label='hero'"), 1);
          assert.equal(await count("analytics_events"), 2);
        },
      );
      await t.test(
        "new accounts are counted once; Google login and the default empty portfolio are not conversions",
        async () => {
          approved = await consent();
          context = {
            consentToken: approved.token,
            attribution: {
              source: "ig",
              campaign: "Automne",
              campaignId: "campaign-123",
              adsetId: "set-1",
              adId: "ad-1",
              capturedAt: new Date().toISOString(),
            },
            fbc: `fb.1.${Date.now()}.real-test-click`,
            fbp: `fb.1.${Date.now()}.12345`,
          };
          await visit(approved, context.attribution);
          const journey = { consentToken: approved.token, sessionId: randomUUID() };
          for (const step of [
            { surface: "site", name: "app_clicked", page: "/fr", label: "nav" },
            { surface: "web", name: "page_view", page: "/register" },
          ])
            assert.equal(
              (
                await request("/api/analytics/events", {
                  ...journey,
                  ...step,
                  eventId: randomUUID(),
                })
              ).status,
              204,
            );
          user = await signup("paid@example.test", context);
          assert.equal(await count("analytics_meta_outbox"), 1);
          assert.equal(
            (
              await sql.query(
                "SELECT has_activated FROM analytics_accounts WHERE user_id=$1",
                [user.user.id],
              )
            ).rows[0].has_activated,
            false,
          );
          assert.equal(
            (
              await request("/api/auth/register", {
                email: user.user.email,
                password: "correct-password",
                analytics: context,
              })
            ).status,
            409,
          );
          await json(
            await request("/api/auth/login", {
              email: user.user.email,
              password: "correct-password",
              analytics: context,
            }),
          );
          await json(
            await request("/api/auth/google", {
              idToken: "fixture",
              analytics: context,
            }),
          );
          await json(
            await request("/api/auth/google", {
              idToken: "fixture",
              analytics: context,
            }),
          );
          googleEmail = user.user.email;
          await json(
            await request("/api/auth/google", {
              idToken: "fixture",
              analytics: context,
            }),
          );
          assert.equal(await count("analytics_meta_outbox"), 2);
          const plain = await signup("no-consent@example.test");
          assert.ok(plain.user.id);
          assert.equal(await count("analytics_meta_outbox"), 2);
        },
      );
      await t.test(
        "first real holding is recorded after a successful write and stays unique",
        async () => {
          const portfolio = (
            await sql.query("SELECT id FROM portfolios WHERE user_id=$1", [
              user.user.id,
            ])
          ).rows[0].id;
          const payload = {
            code: "TEST",
            shares: 2,
            costBasis: 10,
            costBasisCurrency: "EUR",
            assetType: "stock",
          };
          await json(
            await request(
              `/api/portfolios/${portfolio}/stocks`,
              payload,
              user.accessToken,
            ),
            201,
          );
          const first = (
            await sql.query(
              "SELECT activated_at FROM analytics_accounts WHERE user_id=$1",
              [user.user.id],
            )
          ).rows[0].activated_at.toISOString();
          await json(
            await request(
              `/api/portfolios/${portfolio}/stocks`,
              payload,
              user.accessToken,
            ),
            201,
          );
          assert.equal(
            (
              await sql.query(
                "SELECT activated_at FROM analytics_accounts WHERE user_id=$1",
                [user.user.id],
              )
            ).rows[0].activated_at.toISOString(),
            first,
          );
          assert.equal(
            (
              await request(
                `/api/portfolios/${portfolio}/stocks`,
                { ...payload, shares: -1 },
                user.accessToken,
              )
            ).status,
            400,
          );
        },
      );
      await t.test(
        "imports and manual assets count as first activation, including clients without analytics context",
        async () => {
          const { register } = await import(
            "../apps/backend/src/services/auth.service.ts"
          );
          const imported = await register(
            "import@example.test",
            "correct-password",
            "web",
          );
          await json(
            await request(
              "/api/sync/upload?strategy=replace",
              {
                portfolios: [
                  {
                    name: "Imported",
                    isActive: true,
                    stocks: [
                      {
                        id: randomUUID(),
                        code: "TEST",
                        shares: 1,
                        costBasis: 10,
                        costBasisCurrency: "EUR",
                        assetType: "stock",
                      },
                    ],
                  },
                ],
              },
              imported.accessToken,
            ),
          );
          assert.equal(
            (
              await sql.query(
                "SELECT has_activated FROM analytics_accounts WHERE user_id=$1",
                [imported.user.id],
              )
            ).rows[0].has_activated,
            true,
          );
          const manual = await register(
            "manual@example.test",
            "correct-password",
            "web",
          );
          const { mutateDomain } = await import(
            "../apps/backend/src/services/domain-write.service.ts"
          );
          await mutateDomain(manual.user.id, "create_manual_asset", {
            name: "Épargne",
            kind: "cash",
            value: 100,
            currency: "EUR",
          });
          assert.equal(
            (
              await sql.query(
                "SELECT has_activated FROM analytics_accounts WHERE user_id=$1",
                [manual.user.id],
              )
            ).rows[0].has_activated,
            true,
          );
        },
      );
      await t.test(
        "invoice retries, renewals and out-of-order checkout delivery do not duplicate purchases",
        async () => {
          await sql.query(
            "UPDATE users SET stripe_customer_id='cus_fixture' WHERE id=$1",
            [user.user.id],
          );
          const paidAt = Math.ceil(Date.now() / 1000) + 2;
          const invoice = {
            id: "in_initial",
            object: "invoice",
            customer: "cus_fixture",
            amount_paid: 990,
            currency: "eur",
            parent: { subscription_details: { subscription: "sub_fixture" } },
            status_transitions: { paid_at: paidAt },
          };
          await webhook("invoice.paid", invoice);
          assert.equal(await count("analytics_meta_outbox"), 2);
          await webhook("checkout.session.completed", {
            id: "cs_fixture",
            client_reference_id: String(user.user.id),
            subscription: "sub_fixture",
            created: paidAt,
          });
          await webhook("invoice.paid", invoice);
          await webhook("invoice.paid", {
            ...invoice,
            parent: undefined,
            subscription: "sub_fixture",
            id: "in_renewal",
            status_transitions: { paid_at: paidAt + 1 },
          });
          await webhook("invoice.paid", {
            ...invoice,
            id: "in_zero",
            amount_paid: 0,
          });
          await webhook("checkout.session.completed", {
            id: "cs_fixture",
            client_reference_id: String(user.user.id),
            subscription: "sub_fixture",
            created: paidAt,
          });
          assert.equal(await count("analytics_payments"), 2);
          assert.equal(await count("analytics_subscriptions"), 1);
          assert.equal(await count("analytics_meta_outbox"), 3);
          const payload = (
            await sql.query(
              "SELECT payload FROM analytics_meta_outbox WHERE event_id='purchase:sub_fixture'",
            )
          ).rows[0].payload;
          assert.deepEqual(payload.custom_data, {
            value: 9.9,
            currency: "EUR",
          });
          assert.ok(!JSON.stringify(payload).includes(user.user.email));
          assert.ok(!JSON.stringify(payload).includes("TEST"));
          const before = await count("analytics_payments");
          assert.equal(
            (await request("/api/stripe/webhook", invoice)).status,
            400,
          );
          assert.equal(await count("analytics_payments"), before);
        },
      );
      await t.test(
        "reports are admin-only and business totals are separate from tracked cohorts",
        async () => {
          // Auth limiter is scoped per IP; wait-free admin creation through the service avoids unrelated rate limits.
          const { register } = await import(
            "../apps/backend/src/services/auth.service.ts"
          );
          const owner = await register(
            "owner@example.test",
            "correct-password",
          );
          adminToken = owner.accessToken;
          assert.equal((await request("/api/admin/analytics")).status, 401);
          assert.equal(
            (await request("/api/admin/analytics", undefined, user.accessToken))
              .status,
            403,
          );
          const forgedRole = jwt.sign(
            {
              userId: String(user.user.id),
              email: "owner@example.test",
              tier: "paid",
            },
            process.env.JWT_SECRET!,
          );
          assert.equal(
            (await request("/api/admin/analytics", undefined, forgedRole))
              .status,
            403,
          );
          const overview: AnalyticsOverview = await json(
            await request(
              "/api/admin/analytics?days=30",
              undefined,
              adminToken,
            ),
          );
          assert.equal(overview.totals.signups, 5);
          assert.equal(overview.totals.newSubscriptions, 1);
          assert.equal(overview.revenue[0].amount, 19.8);
          assert.equal(overview.premiumFunnel.signups, 2);
          assert.equal(overview.premiumFunnel.paid, 1);
          assert.equal(overview.activationFunnel.activated, 1);
          assert.equal(overview.daily.length, 30);
          assert.equal(
            overview.campaigns.find((row) => row.source === "ig")
              ?.subscriptions,
            1,
          );
          // Both the email and the Google account signed up under the same consent after the "nav" click.
          assert.deepEqual(overview.ctaClicks, [
            { label: "hero", clicks: 1, arrivals: 0, signups: 0 },
            { label: "nav", clicks: 1, arrivals: 1, signups: 2 },
          ]);
          assert.equal(
            (
              await request(
                "/api/admin/analytics?days=999",
                undefined,
                adminToken,
              )
            ).status,
            400,
          );
        },
      );
      await t.test(
        "Meta retries use stable IDs, no raw emails and test receipts remain distinct",
        async () => {
          metaFailure = true;
          await deliverMetaConversions();
          await sql.query(
            "UPDATE analytics_meta_outbox SET next_attempt_at=now() WHERE status='pending'",
          );
          await deliverMetaConversions();
          assert.equal(
            await count("analytics_meta_outbox", "status='test_accepted'"),
            3,
          );
          assert.equal(
            await count("analytics_meta_outbox", "status='accepted'"),
            0,
          );
          assert.equal(
            metaEvents.filter(
              (event) => event.event_id === `registration:${user.user.id}`,
            ).length,
            2,
          );
          assert.equal(
            metaEvents.filter((event) => event.event_name === "Purchase")
              .length,
            1,
          );
          assert.ok(
            metaEvents.every(
              (event) => !JSON.stringify(event).includes("@example.test"),
            ),
          );
          await sql.query(
            "UPDATE analytics_meta_outbox SET status='pending',next_attempt_at=now() WHERE event_id='purchase:sub_fixture'",
          );
          config.META_TEST_EVENT_CODE = undefined;
          const sent = metaEvents.length;
          await deliverMetaConversions();
          assert.equal(metaEvents.length, sent);
          config.META_TEST_EVENT_CODE = "TEST_FIXTURE";
        },
      );
      await t.test(
        "withdrawing consent stops collection and cancels queued conversions",
        async () => {
          await sql.query(
            "UPDATE analytics_meta_outbox SET status='pending',next_attempt_at=now() WHERE event_id='purchase:sub_fixture'",
          );
          const before = await count("analytics_events");
          await json(
            await request("/api/analytics/consent", {
              token: approved.token,
              analytics: false,
              marketing: false,
            }),
          );
          await visit(approved, context.attribution, user.accessToken);
          assert.equal(await count("analytics_events"), before);
          const sends = metaEvents.length;
          await deliverMetaConversions();
          assert.equal(metaEvents.length, sends);
          assert.equal(
            await count("analytics_meta_outbox", "status='cancelled'"),
            1,
          );
        },
      );
      await t.test(
        "internal analytics records signups and payments with Meta disabled even with existing credentials and consent",
        async () => {
          const { register } = await import(
            "../apps/backend/src/services/auth.service.ts"
          );
          const { recordSubscription, recordPayment } = await import(
            "../apps/backend/src/services/analytics.service.ts"
          );
          const legacy = await consent(true, true);
          await register(
            "legacy-marketing@example.test",
            "correct-password",
            "web",
            { consentToken: legacy.token },
          );
          const queuedBefore = await count("analytics_meta_outbox");
          const sentBefore = metaEvents.length;
          const reportBefore = await analyticsOverview(30);
          config.FOLIOMA_META_ENABLED = false;
          const choice = await consent(true, true);
          assert.equal(choice.analytics, true);
          assert.equal(choice.marketing, false);
          const account = await register(
            "internal-only@example.test",
            "correct-password",
            "web",
            { ...context, consentToken: legacy.token },
            "test-browser",
          );
          await visit(choice, context.attribution, account.accessToken);
          await recordSubscription(account.user.id, "sub_internal", new Date());
          await recordPayment({
            userId: account.user.id,
            subscriptionId: "sub_internal",
            invoiceId: "in_internal",
            amount: 499,
            currency: "eur",
            paidAt: new Date(),
          });
          assert.equal(await count("analytics_meta_outbox"), queuedBefore);
          assert.deepEqual(
            (
              await sql.query(
                "SELECT fbc,fbp,user_agent FROM analytics_accounts WHERE user_id=$1",
                [account.user.id],
              )
            ).rows[0],
            { fbc: null, fbp: null, user_agent: null },
          );
          await deliverMetaConversions();
          assert.equal(metaEvents.length, sentBefore);
          const report = await analyticsOverview(30);
          assert.equal(report.meta.enabled, false);
          assert.equal(report.totals.signups, reportBefore.totals.signups + 1);
          assert.equal(
            report.totals.newSubscriptions,
            reportBefore.totals.newSubscriptions + 1,
          );
          assert.equal(
            report.revenue.find((row) => row.currency === "EUR")?.amount,
            24.79,
          );
          assert.equal(
            report.campaigns.find((row) => row.source === "ig")?.subscriptions,
            2,
          );
          await cleanupAnalytics();
          assert.equal(
            await count(
              "analytics_meta_outbox",
              "status IN ('pending','sending')",
            ),
            0,
          );
          config.FOLIOMA_META_ENABLED = true;
        },
      );
      await t.test(
        "Paris days, mature retention cohorts and cleanup are calculated independently of UTC days",
        async () => {
          const prior = await analyticsOverview(1, new Date("2026-10-25T12:00:00Z"));
          const c = await consent(true, false);
          const event = await visit(c);
          const { register } = await import(
            "../apps/backend/src/services/auth.service.ts"
          );
          const cohort = await register(
            "retention@example.test",
            "correct-password",
            "web",
            { consentToken: c.token },
          );
          await sql.query(
            "UPDATE users SET created_at=('2026-10-24T22:30:00Z'::timestamptz AT TIME ZONE current_setting('TimeZone')) WHERE id=$1",
            [cohort.user.id],
          );
          await sql.query(
            "UPDATE analytics_accounts SET created_at='2026-10-17T12:00:00Z' WHERE user_id=$1",
            [cohort.user.id],
          );
          await sql.query(
            "UPDATE analytics_events SET user_id=$1,created_at='2026-10-24T12:00:00Z' WHERE event_id=$2",
            [cohort.user.id, event.eventId],
          );
          const report = await analyticsOverview(
            1,
            new Date("2026-10-25T12:00:00Z"),
          );
          assert.equal(report.startDate, "2026-10-25");
          assert.equal(report.totals.signups, prior.totals.signups + 1);
          const retention = await analyticsOverview(
            30,
            new Date("2026-10-25T12:00:00Z"),
          );
          assert.ok(
            retention.retention.find((row) => row.day === 7)!.returned >= 1,
          );
          await sql.query(
            "UPDATE analytics_events SET created_at=now()-interval '91 days' WHERE event_id=$1",
            [event.eventId],
          );
          const waitingConsent = await consent(false, true);
          const waiting = await signup("waiting@example.test", {
            consentToken: waitingConsent.token,
          });
          await sql.query(
            "UPDATE analytics_meta_outbox SET created_at=now()-interval '8 days' WHERE user_id=$1",
            [waiting.user.id],
          );
          config.META_ACCESS_TOKEN = undefined;
          await cleanupAnalytics();
          assert.equal(
            await count("analytics_events", `event_id='${event.eventId}'`),
            0,
          );
          assert.equal(
            await count("analytics_meta_outbox", "status='expired'"),
            1,
          );
          assert.equal(
            await count(
              "analytics_meta_outbox",
              "status='expired' AND payload <> '{}'::jsonb",
            ),
            0,
          );
          config.ANALYTICS_ENABLED = false;
          assert.equal(
            (await request("/api/analytics/events", event)).status,
            503,
          );
        },
      );
    } finally {
      globalThis.fetch = realFetch;
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
      await closeDB();
      await sql.end();
    }
  },
);
