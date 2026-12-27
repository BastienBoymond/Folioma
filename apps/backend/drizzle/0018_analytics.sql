BEGIN;
-- Apply before enabling ANALYTICS_ENABLED. No sequence privileges are required.
CREATE TABLE IF NOT EXISTS analytics_settings (
  id serial PRIMARY KEY,
  started_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON TABLE analytics_settings TO folioma_app;
INSERT INTO analytics_settings (id) VALUES (1) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS analytics_consents (
  id serial PRIMARY KEY,
  consent_id varchar(36) NOT NULL UNIQUE,
  analytics boolean NOT NULL,
  marketing boolean NOT NULL,
  version varchar(20) NOT NULL DEFAULT '2026-10-23',
  decided_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
GRANT ALL ON TABLE analytics_consents TO folioma_app;

CREATE TABLE IF NOT EXISTS analytics_accounts (
  id serial PRIMARY KEY,
  user_id integer NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  consent_id varchar(36) REFERENCES analytics_consents(consent_id) ON DELETE SET NULL,
  signup_consent_id varchar(36),
  tracked_signup boolean NOT NULL DEFAULT false,
  attribution jsonb,
  fbc varchar(512), fbp varchar(128), user_agent varchar(512),
  marketing_updated_at timestamptz,
  has_activated boolean NOT NULL DEFAULT false,
  activated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE analytics_accounts ADD COLUMN IF NOT EXISTS marketing_updated_at timestamptz;
CREATE INDEX IF NOT EXISTS analytics_accounts_consent_idx ON analytics_accounts(signup_consent_id);
GRANT ALL ON TABLE analytics_accounts TO folioma_app;
-- Existing assets are not a first activation after rollout.
INSERT INTO analytics_accounts (id, user_id, has_activated, created_at)
SELECT row_number() OVER (ORDER BY u.id)::integer + COALESCE((SELECT MAX(id) FROM analytics_accounts), 0), u.id,
  EXISTS (SELECT 1 FROM portfolios p JOIN portfolio_stocks s ON s.portfolio_id=p.id WHERE p.user_id=u.id)
  OR EXISTS (SELECT 1 FROM manual_assets m WHERE m.user_id=u.id),
  u.created_at AT TIME ZONE current_setting('TimeZone')
FROM users u WHERE NOT EXISTS (SELECT 1 FROM analytics_accounts a WHERE a.user_id=u.id)
ON CONFLICT (user_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS analytics_events (
  id serial PRIMARY KEY,
  event_id varchar(36) NOT NULL UNIQUE,
  consent_id varchar(36) NOT NULL REFERENCES analytics_consents(consent_id),
  session_id varchar(36) NOT NULL,
  user_id integer REFERENCES users(id) ON DELETE SET NULL,
  surface varchar(10) NOT NULL,
  name varchar(30) NOT NULL CHECK (name IN ('page_view','view_changed','app_clicked','signup_started')),
  page varchar(80) NOT NULL,
  view varchar(30),
  attribution jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS analytics_events_time_idx ON analytics_events(created_at);
CREATE INDEX IF NOT EXISTS analytics_events_visitor_idx ON analytics_events(consent_id, created_at);
CREATE INDEX IF NOT EXISTS analytics_events_user_idx ON analytics_events(user_id, created_at);
GRANT ALL ON TABLE analytics_events TO folioma_app;

CREATE TABLE IF NOT EXISTS analytics_subscriptions (
  id serial PRIMARY KEY,
  subscription_id varchar(255) NOT NULL UNIQUE,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL,
  first_paid_at timestamptz
);
GRANT ALL ON TABLE analytics_subscriptions TO folioma_app;
CREATE TABLE IF NOT EXISTS analytics_payments (
  id serial PRIMARY KEY,
  invoice_id varchar(255) NOT NULL UNIQUE,
  subscription_id varchar(255) NOT NULL,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency varchar(3) NOT NULL,
  paid_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS analytics_payments_time_idx ON analytics_payments(paid_at);
CREATE INDEX IF NOT EXISTS analytics_payments_subscription_idx ON analytics_payments(subscription_id, paid_at);
GRANT ALL ON TABLE analytics_payments TO folioma_app;

CREATE TABLE IF NOT EXISTS analytics_meta_outbox (
  id serial PRIMARY KEY,
  user_id integer REFERENCES users(id) ON DELETE CASCADE,
  event_id varchar(255) NOT NULL UNIQUE,
  consent_id varchar(36) NOT NULL REFERENCES analytics_consents(consent_id),
  payload jsonb NOT NULL,
  test_event_code varchar(128),
  status varchar(20) NOT NULL DEFAULT 'pending',
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  last_error varchar(120)
);
ALTER TABLE analytics_meta_outbox ADD COLUMN IF NOT EXISTS user_id integer REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE analytics_meta_outbox ADD COLUMN IF NOT EXISTS test_event_code varchar(128);
CREATE INDEX IF NOT EXISTS analytics_meta_due_idx ON analytics_meta_outbox(status, next_attempt_at);
GRANT ALL ON TABLE analytics_meta_outbox TO folioma_app;

INSERT INTO application_id_counters (id, table_name, last_id) VALUES
  (8, 'analytics_consents', 0), (9, 'analytics_accounts', COALESCE((SELECT MAX(id) FROM analytics_accounts),0)),
  (10, 'analytics_events', 0), (11, 'analytics_subscriptions', 0),
  (12, 'analytics_payments', 0), (13, 'analytics_meta_outbox', 0),
  (14, 'users', COALESCE((SELECT MAX(id) FROM users),0)),
  (15, 'refresh_tokens', COALESCE((SELECT MAX(id) FROM refresh_tokens),0))
ON CONFLICT (table_name) DO NOTHING;

COMMIT;
