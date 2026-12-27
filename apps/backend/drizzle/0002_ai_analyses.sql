-- Migration: AI analyses cache
-- Caches AI-generated summaries per stock/crypto to avoid calling Claude in loop
-- Apply manually with psql, in the order of apps/backend/migrations.txt

-- 1. Create the ai_analyses table
CREATE TABLE ai_analyses (
  id serial PRIMARY KEY,
  code varchar(50) NOT NULL,
  asset_type varchar(10) NOT NULL,
  summary text NOT NULL,
  sentiment varchar(10) NOT NULL,
  last_article_date timestamp NOT NULL,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);

-- 2. Indexes
CREATE UNIQUE INDEX ai_analyses_code_idx ON ai_analyses (code);
CREATE INDEX ai_analyses_updated_idx ON ai_analyses (updated_at);
