-- Folioma: ajout du flag "dismissed" sur les enregistrements de versements
-- Apply manually with psql, in the order of apps/backend/migrations.txt

ALTER TABLE "contribution_records"
  ADD COLUMN IF NOT EXISTS "dismissed" boolean NOT NULL DEFAULT false;
