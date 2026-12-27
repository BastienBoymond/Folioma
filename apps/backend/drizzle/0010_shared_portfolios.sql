CREATE TABLE IF NOT EXISTS "shared_portfolios" (
  "id" text PRIMARY KEY,
  "portfolio_id" integer NOT NULL REFERENCES "portfolios"("id") ON DELETE CASCADE,
  "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "expires_at" timestamp,
  "created_at" timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "shared_portfolios_portfolio_idx" ON "shared_portfolios" ("portfolio_id");
CREATE INDEX IF NOT EXISTS "shared_portfolios_user_idx" ON "shared_portfolios" ("user_id");

GRANT ALL ON TABLE "shared_portfolios" TO folioma_app;
