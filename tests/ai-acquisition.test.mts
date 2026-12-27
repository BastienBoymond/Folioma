import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { randomUUID } from "node:crypto";
import { aiReferralSource, campaignAttribution, ANALYTICS_LANDING_PAGES, MARKETING_ROUTES } from "@folioma/core";
import { attributionSchema } from "../apps/backend/src/schemas/analytics.schema.ts";

test("AI referrals use exact aliases and never classify generic search engines", () => {
  for (const [source, expected] of [
    [" ChatGPT ", "chatgpt"], ["www.chatgpt.com", "chatgpt"], ["chat.openai.com", "chatgpt"],
    ["CLAUDE.AI", "claude"], ["claude", "claude"], ["www.perplexity.ai", "perplexity"],
    ["perplexity", "perplexity"], ["gemini.google.com", "gemini"], ["Gemini", "gemini"],
    ["copilot.microsoft.com", "copilot"], ["copilot", "copilot"],
  ]) assert.equal(aiReferralSource(source), expected);
  for (const source of ["google.com", "bing.com", "openai.com", "anthropic.com", "chatgpt.com.evil.test", "notclaude.ai", "__proto__", "", "google"]) assert.equal(aiReferralSource(source), null);
});

test("landing pages are allowlisted and stay with the original non-direct attribution", () => {
  const now = Date.parse("2026-12-03T11:00:00Z");
  for (const route of MARKETING_ROUTES) for (const locale of ["fr", "en"] as const) {
    const first = campaignAttribution(`https://folioma.com${route[locale]}?utm_source=chatgpt.com&token=private#question`, "", undefined, now)!;
    assert.equal(first.landingPage, route[locale]);
    assert.ok(!JSON.stringify(first).includes("private"));
    assert.ok(!JSON.stringify(first).includes("question"));
    assert.deepEqual(campaignAttribution("https://app.folioma.com/register", "https://folioma.com/fr", first, now + 1000), first);
    assert.equal(campaignAttribution("https://app.folioma.com/register", "", first, now + 7 * 86400000), undefined);
    const other = campaignAttribution("https://folioma.com/fr/guide", "https://claude.ai/chat/private", first, now + 1000)!;
    assert.equal(other.source, "claude.ai");
    assert.equal(other.landingPage, "/fr/guide");
  }
  const legacy = { source: "chatgpt.com", capturedAt: new Date(now).toISOString() };
  assert.deepEqual(attributionSchema.parse(legacy), legacy);
  for (const path of ANALYTICS_LANDING_PAGES) assert.equal(attributionSchema.parse({ ...legacy, landingPage: path }).landingPage, path);
  for (const path of ["https://folioma.com/fr", "/fr?prompt=secret", "/fr#secret", "/admin/analytics", "/share", "/connect", "/dashboard", "/fr/unknown"]) {
    assert.equal(attributionSchema.safeParse({ ...legacy, landingPage: path }).success, false);
  }
  assert.equal(campaignAttribution("https://app.folioma.com/share?utm_source=claude&token=secret", "", undefined, now)?.landingPage, undefined);
});

const databaseUrl = process.env.FOLIOMA_TEST_DATABASE_URL;
test("AI acquisition separates period counts, mature signup cohorts, first payments and legacy landings", { skip: !databaseUrl }, async () => {
  const target = new URL(databaseUrl!);
  assert.ok(["localhost", "127.0.0.1"].includes(target.hostname) && target.pathname === "/folioma_test");
  const admin = new pg.Pool({ connectionString: databaseUrl });
  const appUrl = new URL(databaseUrl!);
  appUrl.searchParams.set("options", "-c role=folioma_app");
  Object.assign(process.env, { DATABASE_URL: appUrl.href, JWT_SECRET: "ai-acquisition-test", BILLING_ENABLED: "true", STRIPE_SECRET_KEY: "sk_test_fixture", STRIPE_WEBHOOK_SECRET: "whsec_fixture", ADMIN_EMAILS: "owner@example.test", ANALYTICS_ENABLED: "true", FOLIOMA_META_ENABLED: "false", OAUTH_JWKS: "", OAUTH_COOKIE_KEYS: "" });
  const { analyticsOverview } = await import("../apps/backend/src/services/analytics-report.service.ts");
  const { closeDB } = await import("../apps/backend/src/db/index.ts");
  const now = new Date("2026-12-03T11:00:00Z");
  const page = "/fr/suivi-portefeuille-pea-etf";
  let eventId = 1;
  let subscriptionId = 1;
  try {
    await admin.query("TRUNCATE users,analytics_consents CASCADE");
    await admin.query("GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO folioma_app");
    async function account(id: number, source: string, landing: string | undefined, created: string, activated?: string, paid?: string, tracked = true, owner = false) {
      const consent = randomUUID();
      const attribution = { source, ...(landing ? { landingPage: landing } : {}), capturedAt: created };
      await admin.query("INSERT INTO users (id,email,created_at) VALUES ($1,$2,$3)", [id, owner ? "owner@example.test" : `ai-${id}@example.test`, created]);
      await admin.query("INSERT INTO analytics_consents (id,consent_id,analytics,marketing,expires_at) VALUES ($1,$2,$3,false,$4)", [id, consent, tracked, "2027-01-01"]);
      await admin.query("INSERT INTO analytics_accounts (id,user_id,consent_id,signup_consent_id,tracked_signup,attribution,created_at,has_activated,activated_at) VALUES ($1,$1,$2,$2,$3,$4,$5,$6,$7)", [id, consent, tracked, JSON.stringify(attribution), created, !!activated, activated ?? null]);
      if (tracked) for (const eventSource of id === 1 ? ["chatgpt", "ChatGPT.com", "www.chatgpt.com"] : [source]) {
        await admin.query("INSERT INTO analytics_events (id,event_id,consent_id,session_id,user_id,surface,name,page,attribution,created_at) VALUES ($1,$2,$3,$4,$5,'site','page_view','/fr',$6,$7)", [eventId++, randomUUID(), consent, randomUUID(), id, JSON.stringify({ ...attribution, source: eventSource }), created]);
      }
      if (paid) await payment(id, paid);
    }
    async function payment(userId: number, paid: string) {
      const id = subscriptionId++;
      await admin.query("INSERT INTO analytics_subscriptions (id,subscription_id,user_id,created_at,first_paid_at) VALUES ($1,$2,$3,$4,$4)", [id, `sub_ai_${id}`, userId, paid]);
    }
    await account(1, "chatgpt.com", page, "2026-11-20T10:00:00Z", "2026-11-21T10:00:00Z", "2026-11-23T10:00:00Z");
    await payment(1, "2026-12-02T10:00:00Z");
    await account(2, "chatgpt", page, "2026-12-01T10:00:00Z", "2026-12-02T10:00:00Z", "2026-12-02T10:00:00Z");
    await account(3, "chatgpt.com", "/fr/import-portefeuille-pdf-csv", "2026-11-15T10:00:00Z", "2026-11-23T10:00:00Z", "2026-11-23T10:00:00Z");
    await account(4, "claude.ai", undefined, "2026-11-25T10:00:00Z");
    await account(5, "perplexity.ai", "/fr", "2026-11-23T10:00:00Z", "2026-11-24T10:00:00Z", "2026-11-27T10:00:00Z");
    await account(6, "gemini.google.com", "/register", "2026-11-24T10:00:00Z");
    await account(7, "copilot.microsoft.com", "/en", "2026-11-28T10:00:00Z", undefined, "2026-12-02T10:00:00Z");
    await account(8, "google.com", page, "2026-11-18T10:00:00Z");
    await account(9, "chatgpt.com", page, "2026-11-18T10:00:00Z", undefined, undefined, true, true);
    await account(10, "chatgpt.com", page, "2026-11-18T10:00:00Z", undefined, undefined, false);
    await account(11, "chatgpt", page, "2026-10-10T10:00:00Z", "2026-12-01T10:00:00Z", "2026-12-01T10:00:00Z");
    await account(12, "chatgpt.com.evil.test", page, "2026-11-18T10:00:00Z");
    await account(13, "chatgpt", "/en", "2026-11-26T11:00:00Z", "2026-12-03T11:00:00Z", "2026-12-03T11:00:00Z");
    await account(14, "chatgpt", "/en", "2026-11-26T11:00:00.001Z", "2026-12-03T10:00:00Z");
    await account(15, "claude", "/fr?private=secret", "2026-11-25T10:00:00Z");
    const report = await analyticsOverview(30, now);
    const row = report.aiAcquisition.find((item) => item.source === "chatgpt" && item.landingPage === page);
    assert.deepEqual(row, { source: "chatgpt", landingPage: page, visitors: 2, signups: 2, activations: 3, firstPayments: 3, matureSignups: 1, activatedWithin7Days: 1, paidWithin7Days: 1 });
    const late = report.aiAcquisition.find((item) => item.landingPage === "/fr/import-portefeuille-pdf-csv")!;
    assert.equal(late.activations, 1); assert.equal(late.matureSignups, 1); assert.equal(late.activatedWithin7Days, 0); assert.equal(late.paidWithin7Days, 0);
    const boundary = report.aiAcquisition.find((item) => item.source === "chatgpt" && item.landingPage === "/en")!;
    assert.equal(boundary.signups, 2); assert.equal(boundary.matureSignups, 1); assert.equal(boundary.activatedWithin7Days, 1); assert.equal(boundary.paidWithin7Days, 1);
    const legacy = report.aiAcquisition.find((item) => item.source === "claude")!;
    assert.equal(legacy.landingPage, null); assert.equal(legacy.signups, 2);
    assert.deepEqual([...new Set(report.aiAcquisition.map((item) => item.source))].sort(), ["chatgpt", "claude", "copilot", "gemini", "perplexity"]);
    assert.ok(!JSON.stringify(report.aiAcquisition).includes("secret"));
    assert.equal(report.aiAcquisition.find((item) => item.source === "copilot")!.matureSignups, 0);
    assert.equal(report.aiAcquisition.find((item) => item.source === "perplexity")!.paidWithin7Days, 1);
    const short = await analyticsOverview(1, now);
    assert.equal(short.aiAcquisition.find((item) => item.source === "chatgpt" && item.landingPage === "/en")!.activations, 2);
    assert.equal(short.aiAcquisition.find((item) => item.source === "chatgpt" && item.landingPage === "/en")!.firstPayments, 1);
  } finally { await closeDB(); await admin.end(); }
});
