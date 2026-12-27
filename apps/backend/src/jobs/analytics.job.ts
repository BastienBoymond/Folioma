import cron from "node-cron";
import { sql } from "drizzle-orm";
import { db } from "../db/index.js";
import { config } from "../config.js";

type OutboxRow = {
  id: number;
  payload: Record<string, unknown>;
  attempts: number;
  created_at: Date;
  test_event_code: string | null;
};
export async function deliverMetaConversions(): Promise<void> {
  const pixelId = config.META_PIXEL_ID;
  if (
    !config.ANALYTICS_ENABLED ||
    !config.FOLIOMA_META_ENABLED ||
    !config.META_ACCESS_TOKEN ||
    !pixelId
  )
    return;
  for (let i = 0; i < 20; i++) {
    const row = await db.transaction(async (tx) => {
      await tx.execute(
        sql`UPDATE analytics_meta_outbox SET status='expired',payload='{}'::jsonb WHERE status IN ('pending','sending') AND created_at < now()-interval '7 days'`,
      );
      const claimed = (
        await tx.execute<OutboxRow>(sql`
        SELECT o.id,o.payload,o.attempts,o.created_at,o.test_event_code FROM analytics_meta_outbox o JOIN analytics_consents c ON c.consent_id=o.consent_id
        WHERE (o.status='pending' OR o.status='sending') AND o.test_event_code IS NOT DISTINCT FROM ${config.META_TEST_EVENT_CODE ?? null} AND o.next_attempt_at <= now() AND c.marketing AND c.expires_at > now()
        ORDER BY o.id LIMIT 1 FOR UPDATE OF o SKIP LOCKED`)
      ).rows[0];
      if (claimed)
        await tx.execute(
          sql`UPDATE analytics_meta_outbox SET status='sending',next_attempt_at=now()+interval '2 minutes',attempts=attempts+1 WHERE id=${claimed.id}`,
        );
      return claimed;
    });
    if (!row) return;
    const allowed = (
      await db.execute(
        sql`SELECT o.id FROM analytics_meta_outbox o JOIN analytics_consents c ON c.consent_id=o.consent_id WHERE o.id=${row.id} AND o.status='sending' AND c.marketing AND c.expires_at > now()`,
      )
    ).rows.length;
    if (!allowed) continue;
    let accepted = false;
    let retry = true;
    let error = "network_error";
    try {
      const response = await fetch(
        `https://graph.facebook.com/${config.META_API_VERSION}/${encodeURIComponent(pixelId)}/events`,
        {
          method: "POST",
          signal: AbortSignal.timeout(5000),
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${config.META_ACCESS_TOKEN}`,
          },
          body: JSON.stringify({
            data: [row.payload],
            ...(row.test_event_code
              ? { test_event_code: row.test_event_code }
              : {}),
          }),
        },
      );
      const body: unknown = await response.json();
      accepted =
        response.ok &&
        !!body &&
        typeof body === "object" &&
        "events_received" in body &&
        body.events_received === 1;
      retry = response.status === 429 || response.status >= 500;
      if (
        body &&
        typeof body === "object" &&
        "error" in body &&
        body.error &&
        typeof body.error === "object" &&
        "is_transient" in body.error &&
        body.error.is_transient === true
      )
        retry = true;
      error = `meta_http_${response.status}`;
    } catch {
      /* Keep only an error category; never log the payload or token. */
    }
    const status = accepted
      ? row.test_event_code
        ? "test_accepted"
        : "accepted"
      : retry
        ? "pending"
        : "failed";
    const delay = Math.min(3600, 30 * 2 ** Math.min(row.attempts, 7));
    await db.execute(sql`UPDATE analytics_meta_outbox SET status=${status},last_error=${accepted ? null : error},
      next_attempt_at=now()+${delay}*interval '1 second', accepted_at=${accepted ? new Date() : null},
      payload=CASE WHEN ${accepted} THEN '{}'::jsonb ELSE payload END WHERE id=${row.id} AND status='sending'`);
  }
}
export async function cleanupAnalytics(): Promise<void> {
  if (!config.ANALYTICS_ENABLED) return;
  await db.execute(
    sql`DELETE FROM analytics_page_views WHERE day < (now() AT TIME ZONE 'Europe/Paris')::date - 89`,
  );
  await db.execute(
    sql`DELETE FROM analytics_events WHERE created_at < now()-interval '90 days'`,
  );
  await db.execute(
    sql`UPDATE analytics_meta_outbox SET status='cancelled',payload='{}'::jsonb WHERE status IN ('pending','sending') AND (${!config.FOLIOMA_META_ENABLED} OR consent_id IN (SELECT consent_id FROM analytics_consents WHERE NOT marketing OR expires_at <= now()))`,
  );
  await db.execute(
    sql`UPDATE analytics_meta_outbox SET payload='{}'::jsonb, status=CASE WHEN status IN ('pending','sending') THEN 'expired' ELSE status END WHERE created_at < now()-interval '7 days'`,
  );
  await db.execute(
    sql`UPDATE analytics_accounts SET fbc=NULL,fbp=NULL,user_agent=NULL WHERE ${!config.FOLIOMA_META_ENABLED} OR marketing_updated_at < now()-interval '90 days' OR consent_id IN (SELECT consent_id FROM analytics_consents WHERE NOT marketing OR expires_at <= now())`,
  );
}
export function startAnalyticsJob(): void {
  if (!config.ANALYTICS_ENABLED) return;
  if (config.FOLIOMA_META_ENABLED)
    cron.schedule("* * * * *", () => {
      void deliverMetaConversions().catch(() =>
        console.warn("[Analytics] meta_delivery_failed"),
      );
    });
  cron.schedule("17 * * * *", () => {
    void cleanupAnalytics().catch(() =>
      console.warn("[Analytics] cleanup_failed"),
    );
  });
}
