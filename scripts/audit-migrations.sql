-- Audit en lecture seule des evolutions 0010 a 0021 d'une base Folioma existante.
-- A executer dans la base cible, par exemple depuis la racine du depot :
-- psql "${DATABASE_URL:?DATABASE_URL doit etre definie}" -v ON_ERROR_STOP=1 -f scripts/audit-migrations.sql
-- Le resultat verifie la presence des tables, colonnes et index nommes, pas
-- l'historique d'execution, les donnees de rattrapage, les types ou les permissions.
-- "Structure presente" ne remplace donc pas le controle applicatif/deploiement.
-- Appliquer les migrations MANQUANTES dans l'ordre, puis relancer cet audit.
-- Ne pas rejouer les scripts initiaux 0000/0003 : 0003 supprime des tables.

WITH required_tables(migration, table_name, column_names) AS (
  VALUES
  ('0010_shared_portfolios.sql', 'shared_portfolios', ARRAY['id', 'portfolio_id', 'user_id', 'expires_at', 'created_at']),
  ('0011_simulation_goals.sql', 'portfolio_goals', ARRAY['id', 'portfolio_id', 'monthly_contribution_stocks', 'monthly_contribution_crypto', 'target_amount_stocks', 'target_amount_crypto', 'target_date', 'annual_rate_override_stocks', 'annual_rate_override_crypto', 'created_at', 'updated_at']),
  ('0011_simulation_goals.sql', 'contribution_records', ARRAY['id', 'portfolio_id', 'year_month', 'amount_stocks', 'amount_crypto', 'met', 'is_manual_override', 'created_at', 'updated_at']),
  ('0012_dismissed_contributions.sql', 'contribution_records', ARRAY['dismissed']),
  ('0013_stock_sectors.sql', 'stock_sectors', ARRAY['id', 'isin', 'sector_en', 'quote_type', 'resolved_at']),
  ('0014_dividend_dashboard.sql', 'dividend_cache_meta', ARRAY['data_version', 'coverage']),
  ('0015_purchase_currency_and_market_cache.sql', 'market_data_cache', ARRAY['id', 'key', 'value', 'updated_at']),
  ('0015_purchase_currency_and_market_cache.sql', 'portfolio_stocks', ARRAY['cost_basis_currency']),
  ('0015_purchase_currency_and_market_cache.sql', 'stock_prices', ARRAY['calculation_version']),
  ('0015_purchase_currency_and_market_cache.sql', 'portfolio_stock_snapshots', ARRAY['calculation_version']),
  ('0015_purchase_currency_and_market_cache.sql', 'portfolio_snapshots', ARRAY['calculation_version']),
  ('0016_manual_assets.sql', 'manual_assets', ARRAY['id', 'asset_id', 'user_id', 'name', 'kind', 'value', 'currency', 'updated_at']),
  ('0017_integrations.sql', 'application_id_counters', ARRAY['id', 'table_name', 'last_id']),
  ('0017_integrations.sql', 'integration_credentials', ARRAY['id', 'credential_id', 'user_id', 'kind', 'name', 'permission', 'token_hash', 'prefix', 'oauth_grant_id', 'created_at', 'expires_at', 'last_used_at', 'revoked_at', 'oauth_client_id']),
  ('0017_integrations.sql', 'integration_activity', ARRAY['id', 'user_id', 'credential_id', 'credential_name', 'action', 'created_at']),
  ('0017_integrations.sql', 'integration_operations', ARRAY['id', 'credential_id', 'request_key', 'request_hash', 'status', 'response', 'expires_at']),
  ('0017_integrations.sql', 'integration_oauth_store', ARRAY['id', 'model', 'storage_key', 'payload', 'grant_id', 'uid', 'user_code', 'expires_at']),
  ('0018_analytics.sql', 'analytics_settings', ARRAY['id', 'started_at']),
  ('0018_analytics.sql', 'analytics_consents', ARRAY['id', 'consent_id', 'analytics', 'marketing', 'version', 'decided_at', 'expires_at']),
  ('0018_analytics.sql', 'analytics_accounts', ARRAY['id', 'user_id', 'consent_id', 'signup_consent_id', 'tracked_signup', 'attribution', 'fbc', 'fbp', 'user_agent', 'marketing_updated_at', 'has_activated', 'activated_at', 'created_at']),
  ('0018_analytics.sql', 'analytics_events', ARRAY['id', 'event_id', 'consent_id', 'session_id', 'user_id', 'surface', 'name', 'page', 'view', 'attribution', 'created_at']),
  ('0018_analytics.sql', 'analytics_subscriptions', ARRAY['id', 'subscription_id', 'user_id', 'created_at', 'first_paid_at']),
  ('0018_analytics.sql', 'analytics_payments', ARRAY['id', 'invoice_id', 'subscription_id', 'user_id', 'amount_minor', 'currency', 'paid_at']),
  ('0018_analytics.sql', 'analytics_meta_outbox', ARRAY['id', 'user_id', 'event_id', 'consent_id', 'payload', 'test_event_code', 'status', 'attempts', 'next_attempt_at', 'created_at', 'accepted_at', 'last_error']),
  ('0019_anonymous_page_views.sql', 'analytics_page_views', ARRAY['day', 'surface', 'page', 'page_views']),
  ('0019_anonymous_page_views.sql', 'analytics_settings', ARRAY['page_views_started_at']),
  ('0020_analytics_cta_label.sql', 'analytics_events', ARRAY['label']),
  ('0021_contribution_plan.sql', 'portfolios', ARRAY['contribution_plan'])
), required_indexes(migration, index_name) AS (
  VALUES
  ('0010_shared_portfolios.sql', 'shared_portfolios_portfolio_idx'),
  ('0010_shared_portfolios.sql', 'shared_portfolios_user_idx'),
  ('0011_simulation_goals.sql', 'portfolio_goals_portfolio_idx'),
  ('0011_simulation_goals.sql', 'contribution_records_pid_ym_idx'),
  ('0011_simulation_goals.sql', 'contribution_records_portfolio_idx'),
  ('0013_stock_sectors.sql', 'stock_sectors_isin_idx'),
  ('0016_manual_assets.sql', 'manual_assets_user_asset_idx'),
  ('0017_integrations.sql', 'integration_credentials_user_idx'),
  ('0017_integrations.sql', 'integration_credentials_oauth_client_idx'),
  ('0017_integrations.sql', 'integration_activity_user_date_idx'),
  ('0017_integrations.sql', 'integration_operations_expiry_idx'),
  ('0017_integrations.sql', 'integration_oauth_grant_idx'),
  ('0017_integrations.sql', 'integration_oauth_uid_idx'),
  ('0017_integrations.sql', 'integration_oauth_expiry_idx'),
  ('0018_analytics.sql', 'analytics_accounts_consent_idx'),
  ('0018_analytics.sql', 'analytics_events_time_idx'),
  ('0018_analytics.sql', 'analytics_events_visitor_idx'),
  ('0018_analytics.sql', 'analytics_events_user_idx'),
  ('0018_analytics.sql', 'analytics_payments_time_idx'),
  ('0018_analytics.sql', 'analytics_payments_subscription_idx'),
  ('0018_analytics.sql', 'analytics_meta_due_idx')
), relations AS (
  SELECT *, to_regclass(format('%I.%I', current_schema(), table_name)) AS relation_id
  FROM required_tables
), checks AS (
  SELECT migration, 'table ' || table_name AS element,
    EXISTS (SELECT 1 FROM pg_class WHERE oid = relation_id AND relkind IN ('r', 'p')) AS present
  FROM relations
  UNION ALL
  SELECT migration, 'colonne ' || table_name || '.' || column_name,
    EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = relation_id AND attname = column_name AND attnum > 0 AND NOT attisdropped)
  FROM relations CROSS JOIN LATERAL unnest(column_names) AS c(column_name)
  WHERE relation_id IS NOT NULL
  UNION ALL
  SELECT migration, 'index ' || index_name,
    EXISTS (SELECT 1 FROM pg_index WHERE indexrelid = to_regclass(format('%I.%I', current_schema(), index_name)) AND indisvalid)
  FROM required_indexes
)
SELECT migration,
  CASE WHEN bool_and(present) THEN 'Structure presente' ELSE 'Elements manquants' END AS resultat,
  COALESCE(string_agg(element, ', ' ORDER BY element) FILTER (WHERE NOT present), '') AS details
FROM checks
GROUP BY migration
ORDER BY migration;
