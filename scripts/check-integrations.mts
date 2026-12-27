import pg from "pg";
import { config } from "../apps/backend/src/config.js";
import { createIntegrationOAuth } from "../apps/backend/src/services/integration-oauth.service.js";
import { closeDB } from "../apps/backend/src/db/index.js";

const client = new pg.Client({ connectionString: config.DATABASE_URL });
try {
  if (!createIntegrationOAuth())
    throw new Error(
      "Configurez OAUTH_JWKS et OAUTH_COOKIE_KEYS avant de publier les connexions IA.",
    );
  await client.connect();
  for (const table of [
    "application_id_counters",
    "integration_credentials",
    "integration_activity",
    "integration_operations",
    "integration_oauth_store",
  ]) {
    const result = await client.query("SELECT to_regclass($1) AS relation", [
      table,
    ]);
    if (!result.rows[0].relation)
      throw new Error(
        "Appliquez la migration 0017_integrations.sql avant le déploiement.",
      );
    const permissions = await client.query(
      "SELECT bool_and(has_table_privilege(current_user, $1, permission)) AS allowed FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE']) AS permission",
      [table],
    );
    if (!permissions.rows[0].allowed)
      throw new Error(`Permissions de table manquantes : ${table}`);
  }
  if (
    (
      await client.query(
        "SELECT count(*)::int AS count FROM application_id_counters WHERE table_name IN ('portfolios','portfolio_goals','contribution_records','integration_credentials','integration_activity','integration_operations','integration_oauth_store')",
      )
    ).rows[0].count !== 7
  )
    throw new Error("Compteurs incomplets : réappliquez la migration 0017.");
  console.log("Configuration OAuth et migration des intégrations présentes.");
} finally {
  await client.end();
  await closeDB();
}
