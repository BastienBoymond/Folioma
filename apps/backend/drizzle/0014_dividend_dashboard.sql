-- Deploy before the dividend dashboard backend. Existing rows remain untrusted
-- until they have been fetched again with verified source currencies.
ALTER TABLE "dividend_cache_meta" ADD COLUMN IF NOT EXISTS "data_version" integer NOT NULL DEFAULT 0;
ALTER TABLE "dividend_cache_meta" ADD COLUMN IF NOT EXISTS "coverage" jsonb;
