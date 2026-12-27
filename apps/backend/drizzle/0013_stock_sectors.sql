-- Folioma: cache des secteurs Yahoo Finance par ISIN
-- Apply manually with psql, in the order of apps/backend/migrations.txt

CREATE TABLE IF NOT EXISTS "stock_sectors" (
  "id" serial PRIMARY KEY,
  "isin" varchar(12) NOT NULL,
  "sector_en" varchar(50),
  "quote_type" varchar(20),
  "resolved_at" timestamp NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "stock_sectors_isin_idx" ON "stock_sectors" ("isin");

GRANT ALL ON TABLE "stock_sectors" TO folioma_app;
