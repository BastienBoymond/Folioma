import { sql } from "drizzle-orm";
import type { db } from "./index.js";
type DomainTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function allocateId(
  tx: DomainTransaction,
  table:
    | "users"
    | "refresh_tokens"
    | "analytics_consents"
    | "analytics_accounts"
    | "analytics_events"
    | "analytics_subscriptions"
    | "analytics_payments"
    | "analytics_meta_outbox"
    | "portfolios"
    | "portfolio_goals"
    | "contribution_records"
    | "integration_credentials"
    | "integration_activity"
    | "integration_operations"
    | "integration_oauth_store",
): Promise<number> {
  const result = await tx.execute<{ id: number }>(
    sql`UPDATE application_id_counters SET last_id = GREATEST(last_id + 1, (SELECT COALESCE(MAX(id), 0) + 1 FROM ${sql.identifier(table)})) WHERE table_name = ${table} RETURNING last_id AS id`,
  );
  if (!result.rows.length)
    throw new Error("Migration des compteurs manquante.");
  return result.rows[0].id;
}
