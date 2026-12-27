import { randomUUID, createHash, createHmac } from "node:crypto";
import jwt from "jsonwebtoken";
import { sql } from "drizzle-orm";
import type {
  AnalyticsConsentInput,
  AnalyticsContext,
  AnalyticsEventInput,
  AnalyticsConsent,
  AnalyticsPageViewInput,
} from "@folioma/shared-types";
import { currentAttribution } from "@folioma/core";
import { config } from "../config.js";
import { db } from "../db/index.js";
import { allocateId } from "../db/ids.js";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type ConsentRow = {
  consent_id: string;
  analytics: boolean;
  marketing: boolean;
  expires_at: Date;
};
export async function countAnalyticsPageView(input: AnalyticsPageViewInput): Promise<void> {
  await db.execute(sql`INSERT INTO analytics_page_views (day,surface,page,page_views)
    VALUES ((now() AT TIME ZONE 'Europe/Paris')::date,${input.surface},${input.page},1)
    ON CONFLICT (day,surface,page) DO UPDATE
    SET page_views=analytics_page_views.page_views+1`);
}

const json = (value: unknown) => sql`${JSON.stringify(value)}::jsonb`;
export function isAnalyticsAdmin(email: string): boolean {
  return (config.ADMIN_EMAILS ?? "")
    .split(",")
    .some((value) => value.trim().toLowerCase() === email.toLowerCase());
}
function consentKey(): string {
  return createHmac("sha256", config.JWT_SECRET)
    .update("folioma:analytics:consent:v1")
    .digest("hex");
}
function consentId(token: string): string | null {
  try {
    const value = jwt.verify(token, consentKey(), {
      algorithms: ["HS256"],
      audience: "folioma-analytics-consent",
    });
    return typeof value !== "string" && typeof value.sub === "string"
      ? value.sub
      : null;
  } catch {
    return null;
  }
}
export async function readConsent(
  token: string | undefined,
  executor: Tx | typeof db = db,
): Promise<ConsentRow | undefined> {
  const id = token && consentId(token);
  if (!id) return undefined;
  return (
    await executor.execute<ConsentRow>(
      sql`SELECT consent_id, analytics, marketing, expires_at FROM analytics_consents WHERE consent_id=${id} AND expires_at > now()`,
    )
  ).rows[0];
}
export async function saveConsent(
  input: AnalyticsConsentInput,
): Promise<AnalyticsConsent> {
  const marketing = config.FOLIOMA_META_ENABLED && input.marketing;
  const existing = input.token ? consentId(input.token) : null;
  if (input.token && !existing)
    throw Object.assign(
      new Error("Préférence expirée. Renouvelez votre choix."),
      { status: 400 },
    );
  const id = existing ?? randomUUID();
  const expiry = new Date();
  expiry.setUTCMonth(expiry.getUTCMonth() + 6);
  await db.transaction(async (tx) => {
    await tx.execute(sql`INSERT INTO analytics_consents (id, consent_id, analytics, marketing, expires_at)
      VALUES (${await allocateId(tx, "analytics_consents")}, ${id}, ${input.analytics}, ${marketing}, ${expiry})
      ON CONFLICT (consent_id) DO UPDATE SET analytics=EXCLUDED.analytics, marketing=EXCLUDED.marketing, decided_at=now(), expires_at=EXCLUDED.expires_at`);
    if (!marketing) {
      await tx.execute(
        sql`UPDATE analytics_meta_outbox SET status='cancelled', payload='{}'::jsonb WHERE consent_id=${id} AND status IN ('pending','sending')`,
      );
      await tx.execute(
        sql`UPDATE analytics_accounts SET fbc=NULL, fbp=NULL, user_agent=NULL WHERE consent_id=${id}`,
      );
    }
  });
  return {
    token: jwt.sign({}, consentKey(), {
      algorithm: "HS256",
      subject: id,
      audience: "folioma-analytics-consent",
      expiresIn: Math.floor((expiry.getTime() - Date.now()) / 1000),
    }),
    analytics: input.analytics,
    marketing,
    expiresAt: expiry.toISOString(),
  };
}
export async function collectAnalytics(
  event: AnalyticsEventInput,
  userId?: number,
): Promise<void> {
  await db.transaction(async (tx) => {
    const consent = await readConsent(event.consentToken, tx);
    if (!consent?.analytics) return;
    if (userId) {
      const user = (
        await tx.execute<{ email: string }>(
          sql`SELECT email FROM users WHERE id=${userId}`,
        )
      ).rows[0];
      if (!user || isAnalyticsAdmin(user.email)) return;
    }
    await tx.execute(sql`INSERT INTO analytics_events (id,event_id,consent_id,session_id,user_id,surface,name,page,view,label,attribution)
      VALUES (${await allocateId(tx, "analytics_events")},${event.eventId},${consent.consent_id},${event.sessionId},${userId ?? null},${event.surface},${event.name},${event.page},${event.view ?? null},${event.label ?? null},${json(currentAttribution(event.attribution) ?? null)}) ON CONFLICT (event_id) DO NOTHING`);
  });
}
export async function recordAnalyticsSignup(
  tx: Tx,
  userId: number,
  email: string,
  context?: AnalyticsContext,
  userAgent?: string,
): Promise<void> {
  if (!config.ANALYTICS_ENABLED) return;
  const consent = await readConsent(context?.consentToken, tx);
  const admin = isAnalyticsAdmin(email);
  const tracked = !!consent?.analytics && !admin;
  const marketing =
    config.FOLIOMA_META_ENABLED && !!consent?.marketing && !admin;
  await tx.execute(sql`INSERT INTO analytics_accounts (id,user_id,consent_id,signup_consent_id,tracked_signup,attribution,fbc,fbp,user_agent,marketing_updated_at)
    VALUES (${await allocateId(tx, "analytics_accounts")},${userId},${consent?.consent_id ?? null},${tracked ? consent!.consent_id : null},${tracked},${json(tracked ? (currentAttribution(context?.attribution) ?? null) : null)},${marketing ? (context?.fbc ?? null) : null},${marketing ? (context?.fbp ?? null) : null},${marketing ? (userAgent?.slice(0, 512) ?? null) : null},${marketing ? new Date() : null}) ON CONFLICT (user_id) DO NOTHING`);
  if (marketing)
    await enqueueMeta(
      tx,
      userId,
      "CompleteRegistration",
      `registration:${userId}`,
      new Date(),
    );
}
export async function updateAnalyticsIdentity(
  userId: number,
  context?: AnalyticsContext,
  userAgent?: string,
): Promise<void> {
  if (!config.ANALYTICS_ENABLED || !context) return;
  const consent = await readConsent(context.consentToken);
  if (!consent) return;
  const marketing = config.FOLIOMA_META_ENABLED && consent.marketing;
  await db.execute(
    sql`UPDATE analytics_accounts SET consent_id=${consent.consent_id}, marketing_updated_at=${marketing ? new Date() : null}, fbc=${marketing ? (context.fbc ?? null) : null}, fbp=${marketing ? (context.fbp ?? null) : null}, user_agent=${marketing ? (userAgent?.slice(0, 512) ?? null) : null} WHERE user_id=${userId}`,
  );
}
export async function recordActivation(tx: Tx, userId: number): Promise<void> {
  if (!config.ANALYTICS_ENABLED) return;
  await tx.execute(
    sql`UPDATE analytics_accounts SET has_activated=true, activated_at=now() WHERE user_id=${userId} AND NOT has_activated`,
  );
}
async function enqueueMeta(
  tx: Tx,
  userId: number,
  name: "CompleteRegistration" | "Purchase",
  eventId: string,
  time: Date,
  customData?: { value: number; currency: string },
): Promise<void> {
  if (!config.FOLIOMA_META_ENABLED) return;
  const row = (
    await tx.execute<{
      email: string;
      consent_id: string;
      fbc: string | null;
      fbp: string | null;
      user_agent: string | null;
    }>(sql`
    SELECT u.email,a.consent_id,a.fbc,a.fbp,a.user_agent FROM analytics_accounts a JOIN users u ON u.id=a.user_id JOIN analytics_consents c ON c.consent_id=a.consent_id
    WHERE a.user_id=${userId} AND c.marketing AND c.expires_at > now()`)
  ).rows[0];
  if (!row || isAnalyticsAdmin(row.email)) return;
  const payload = {
    event_name: name,
    event_id: eventId,
    event_time: Math.floor(time.getTime() / 1000),
    action_source: "website",
    event_source_url: `${config.SITE_URL}/${name === "Purchase" ? "pricing" : "register"}`,
    user_data: {
      em: [
        createHash("sha256")
          .update(row.email.trim().toLowerCase())
          .digest("hex"),
      ],
      ...(row.fbc ? { fbc: row.fbc } : {}),
      ...(row.fbp ? { fbp: row.fbp } : {}),
      ...(row.user_agent ? { client_user_agent: row.user_agent } : {}),
    },
    ...(customData ? { custom_data: customData } : {}),
  };
  await tx.execute(sql`INSERT INTO analytics_meta_outbox (id,user_id,event_id,consent_id,payload,created_at,test_event_code)
    VALUES (${await allocateId(tx, "analytics_meta_outbox")},${userId},${eventId},${row.consent_id},${json(payload)},${time},${config.META_TEST_EVENT_CODE ?? null}) ON CONFLICT (event_id) DO NOTHING`);
}
export function stripeMajorAmount(minor: number, currency: string): number {
  // Stripe charges HUF/TWD in two decimals; ISK/UGX are also represented with two decimal places.
  const zero = new Set([
    "bif",
    "clp",
    "djf",
    "gnf",
    "jpy",
    "kmf",
    "krw",
    "mga",
    "pyg",
    "rwf",
    "vnd",
    "vuv",
    "xaf",
    "xof",
    "xpf",
  ]);
  const three = new Set(["bhd", "jod", "kwd", "omr", "tnd"]);
  return (
    minor /
    (zero.has(currency.toLowerCase())
      ? 1
      : three.has(currency.toLowerCase())
        ? 1000
        : 100)
  );
}
async function reconcileSubscription(
  tx: Tx,
  subscriptionId: string,
): Promise<void> {
  const subscription = (
    await tx.execute<{ user_id: number; first_paid_at: Date | null }>(
      sql`SELECT user_id,first_paid_at FROM analytics_subscriptions WHERE subscription_id=${subscriptionId} FOR UPDATE`,
    )
  ).rows[0];
  if (!subscription || subscription.first_paid_at) return;
  const payment = (
    await tx.execute<{
      paid_at: string;
      amount_minor: string;
      currency: string;
    }>(
      sql`SELECT paid_at,amount_minor,currency FROM analytics_payments WHERE subscription_id=${subscriptionId} ORDER BY paid_at,invoice_id LIMIT 1`,
    )
  ).rows[0];
  if (!payment) return;
  await tx.execute(
    sql`UPDATE analytics_subscriptions SET first_paid_at=${payment.paid_at} WHERE subscription_id=${subscriptionId}`,
  );
  await enqueueMeta(
    tx,
    subscription.user_id,
    "Purchase",
    `purchase:${subscriptionId}`,
    new Date(payment.paid_at),
    {
      value: stripeMajorAmount(Number(payment.amount_minor), payment.currency),
      currency: payment.currency.toUpperCase(),
    },
  );
}
export async function recordSubscription(
  userId: number,
  subscriptionId: string,
  createdAt: Date,
): Promise<void> {
  if (!config.ANALYTICS_ENABLED) return;
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(${"analytics_subscription:" + subscriptionId}))`,
    );
    await tx.execute(sql`INSERT INTO analytics_subscriptions (id,user_id,subscription_id,created_at)
      SELECT ${await allocateId(tx, "analytics_subscriptions")},${userId},${subscriptionId},${createdAt} WHERE ${createdAt} >= (SELECT started_at FROM analytics_settings WHERE id=1) ON CONFLICT (subscription_id) DO NOTHING`);
    await reconcileSubscription(tx, subscriptionId);
  });
}
export async function recordPayment(input: {
  userId: number;
  subscriptionId: string;
  invoiceId: string;
  amount: number;
  currency: string;
  paidAt: Date;
}): Promise<void> {
  if (!config.ANALYTICS_ENABLED || input.amount <= 0) return;
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(${"analytics_subscription:" + input.subscriptionId}))`,
    );
    await tx.execute(sql`INSERT INTO analytics_payments (id,user_id,subscription_id,invoice_id,amount_minor,currency,paid_at)
      VALUES (${await allocateId(tx, "analytics_payments")},${input.userId},${input.subscriptionId},${input.invoiceId},${input.amount},${input.currency.toLowerCase()},${input.paidAt}) ON CONFLICT (invoice_id) DO NOTHING`);
    await reconcileSubscription(tx, input.subscriptionId);
  });
}
