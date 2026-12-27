BEGIN;

ALTER TABLE "portfolio_stocks" ADD COLUMN IF NOT EXISTS "cost_basis_currency" varchar(3) NOT NULL DEFAULT 'EUR';
ALTER TABLE "stock_prices" ADD COLUMN IF NOT EXISTS "calculation_version" integer NOT NULL DEFAULT 1;
ALTER TABLE "portfolio_stock_snapshots" ADD COLUMN IF NOT EXISTS "calculation_version" integer NOT NULL DEFAULT 1;
ALTER TABLE "portfolio_snapshots" ADD COLUMN IF NOT EXISTS "calculation_version" integer NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS "market_data_cache" (
  "id" serial PRIMARY KEY,
  "key" text NOT NULL UNIQUE,
  "value" jsonb NOT NULL,
  "updated_at" timestamp NOT NULL DEFAULT now()
);
GRANT ALL ON TABLE "market_data_cache" TO folioma_app;

COMMIT;
