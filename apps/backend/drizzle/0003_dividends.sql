-- 0003_dividends.sql
-- Apply manually with psql, in the order of apps/backend/migrations.txt

-- Drop old tables if they exist (from previous version)
DROP TABLE IF EXISTS "dividends";
DROP TABLE IF EXISTS "dividend_cache_meta";

CREATE TABLE "dividends" (
  "id" serial PRIMARY KEY,
  "code" varchar(50) NOT NULL,
  "fiscal_year" integer NOT NULL,
  "ex_date" varchar(10) NOT NULL,
  "pay_date" varchar(10),
  "amount" double precision NOT NULL,
  "currency" varchar(5) NOT NULL DEFAULT 'EUR',
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now()
);

-- Unique on code + ex_date (not fiscal_year, since quarterly stocks have 4 per year)
CREATE UNIQUE INDEX "dividends_code_exdate_idx" ON "dividends" ("code", "ex_date");
CREATE INDEX "dividends_code_idx" ON "dividends" ("code");
CREATE INDEX "dividends_ex_date_idx" ON "dividends" ("ex_date");

CREATE TABLE "dividend_cache_meta" (
  "id" serial PRIMARY KEY,
  "code" varchar(50) NOT NULL UNIQUE,
  "last_scraped_at" timestamp NOT NULL DEFAULT now(),
  "has_data" boolean NOT NULL DEFAULT false
);

-- Grant permissions (replace folioma with your PostgreSQL user)
GRANT ALL PRIVILEGES ON TABLE dividends TO folioma;
GRANT ALL PRIVILEGES ON TABLE dividend_cache_meta TO folioma;
GRANT USAGE, SELECT, UPDATE ON SEQUENCE dividends_id_seq TO folioma;
GRANT USAGE, SELECT, UPDATE ON SEQUENCE dividend_cache_meta_id_seq TO folioma;
