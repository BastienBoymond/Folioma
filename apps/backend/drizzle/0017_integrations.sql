-- Run with the migration account before deploying the integration endpoints.
-- Durable high-water marks prevent reuse after deletion, without nextval().
CREATE TABLE IF NOT EXISTS application_id_counters (
  id serial PRIMARY KEY,
  table_name varchar(64) NOT NULL UNIQUE,
  last_id integer NOT NULL DEFAULT 0
);
GRANT ALL ON TABLE application_id_counters TO folioma_app;
INSERT INTO application_id_counters (id, table_name) VALUES
  (1, 'portfolios'), (2, 'portfolio_goals'), (3, 'contribution_records'),
  (4, 'integration_credentials'), (5, 'integration_activity'),
  (6, 'integration_operations'), (7, 'integration_oauth_store')
ON CONFLICT (table_name) DO NOTHING;
UPDATE application_id_counters SET last_id = GREATEST(last_id, (SELECT COALESCE(MAX(id), 0) FROM portfolios)) WHERE table_name = 'portfolios';

CREATE TABLE IF NOT EXISTS integration_credentials (
  id serial PRIMARY KEY,
  credential_id varchar(36) NOT NULL UNIQUE,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind varchar(10) NOT NULL CHECK (kind IN ('key', 'oauth')),
  name varchar(100) NOT NULL,
  permission varchar(20) NOT NULL CHECK (permission IN ('read', 'read_write')),
  token_hash varchar(64) UNIQUE,
  prefix varchar(24),
  oauth_grant_id text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  last_used_at timestamptz,
  revoked_at timestamptz
);
CREATE INDEX IF NOT EXISTS integration_credentials_user_idx ON integration_credentials(user_id);
ALTER TABLE integration_credentials ADD COLUMN IF NOT EXISTS oauth_client_id text;
CREATE INDEX IF NOT EXISTS integration_credentials_oauth_client_idx ON integration_credentials(user_id, oauth_client_id);
GRANT ALL ON TABLE integration_credentials TO folioma_app;

CREATE TABLE IF NOT EXISTS integration_activity (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  credential_id varchar(36) NOT NULL,
  credential_name varchar(100) NOT NULL,
  action varchar(100) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS integration_activity_user_date_idx ON integration_activity(user_id, created_at);
GRANT ALL ON TABLE integration_activity TO folioma_app;

CREATE TABLE IF NOT EXISTS integration_operations (
  id serial PRIMARY KEY,
  credential_id varchar(36) NOT NULL REFERENCES integration_credentials(credential_id) ON DELETE CASCADE,
  request_key varchar(128) NOT NULL,
  request_hash varchar(64) NOT NULL,
  status integer NOT NULL,
  response jsonb NOT NULL,
  expires_at timestamptz NOT NULL,
  UNIQUE(credential_id, request_key)
);
CREATE INDEX IF NOT EXISTS integration_operations_expiry_idx ON integration_operations(expires_at);
GRANT ALL ON TABLE integration_operations TO folioma_app;

CREATE TABLE IF NOT EXISTS integration_oauth_store (
  id serial PRIMARY KEY,
  model varchar(50) NOT NULL,
  storage_key varchar(64) NOT NULL UNIQUE,
  payload jsonb NOT NULL,
  grant_id text,
  uid text,
  user_code text,
  expires_at timestamptz
);
CREATE INDEX IF NOT EXISTS integration_oauth_grant_idx ON integration_oauth_store(grant_id);
CREATE INDEX IF NOT EXISTS integration_oauth_uid_idx ON integration_oauth_store(uid);
CREATE INDEX IF NOT EXISTS integration_oauth_expiry_idx ON integration_oauth_store(expires_at);
GRANT ALL ON TABLE integration_oauth_store TO folioma_app;
