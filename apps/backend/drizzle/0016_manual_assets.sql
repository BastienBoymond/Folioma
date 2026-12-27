BEGIN;
CREATE TABLE IF NOT EXISTS "manual_assets" (
  "id" serial PRIMARY KEY,
  "asset_id" varchar(36) NOT NULL,
  "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "name" varchar(100) NOT NULL,
  "kind" varchar(30) NOT NULL,
  "value" double precision NOT NULL CHECK ("value" >= 0 AND "value" <= 9007199254740991),
  "currency" varchar(3) NOT NULL,
  "updated_at" timestamp NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "manual_assets_user_asset_idx" ON "manual_assets" ("user_id", "asset_id");
GRANT ALL ON TABLE "manual_assets" TO folioma_app;
COMMIT;
