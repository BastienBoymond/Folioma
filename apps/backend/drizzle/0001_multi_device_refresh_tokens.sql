-- Migration: multi-device refresh tokens
-- Allows mobile + chrome extension to stay logged in simultaneously
-- Apply manually with psql, in the order of apps/backend/migrations.txt

-- 1. Create the refresh_tokens table
CREATE TABLE refresh_tokens (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash varchar(64) NOT NULL,
  device_label varchar(50),
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX refresh_tokens_user_idx ON refresh_tokens (user_id);
CREATE UNIQUE INDEX refresh_tokens_hash_idx ON refresh_tokens (token_hash);

-- 2. Drop the old single-token column from users
ALTER TABLE users DROP COLUMN IF EXISTS refresh_token;
