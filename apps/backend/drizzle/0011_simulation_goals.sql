-- Folioma: objectifs d'investissement et suivi des versements
-- Apply manually with psql, in the order of apps/backend/migrations.txt

CREATE TABLE IF NOT EXISTS "portfolio_goals" (
  "id" serial PRIMARY KEY,
  "portfolio_id" integer NOT NULL REFERENCES "portfolios"("id") ON DELETE CASCADE,
  "monthly_contribution_stocks" double precision NOT NULL DEFAULT 0,
  "monthly_contribution_crypto" double precision NOT NULL DEFAULT 0,
  "target_amount_stocks" double precision,
  "target_amount_crypto" double precision,
  "target_date" varchar(10),
  "annual_rate_override_stocks" double precision,
  "annual_rate_override_crypto" double precision,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "portfolio_goals_portfolio_idx" ON "portfolio_goals" ("portfolio_id");

GRANT ALL ON TABLE "portfolio_goals" TO folioma_app;


CREATE TABLE IF NOT EXISTS "contribution_records" (
  "id" serial PRIMARY KEY,
  "portfolio_id" integer NOT NULL REFERENCES "portfolios"("id") ON DELETE CASCADE,
  "year_month" varchar(7) NOT NULL,
  "amount_stocks" double precision NOT NULL DEFAULT 0,
  "amount_crypto" double precision NOT NULL DEFAULT 0,
  "met" boolean NOT NULL DEFAULT false,
  "is_manual_override" boolean NOT NULL DEFAULT false,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "contribution_records_pid_ym_idx" ON "contribution_records" ("portfolio_id", "year_month");
CREATE INDEX IF NOT EXISTS "contribution_records_portfolio_idx" ON "contribution_records" ("portfolio_id");

GRANT ALL ON TABLE "contribution_records" TO folioma_app;
