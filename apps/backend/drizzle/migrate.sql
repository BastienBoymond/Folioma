-- Folioma: initial schema for PostgreSQL
-- Apply manually with psql, in the order of apps/backend/migrations.txt

CREATE TABLE users (
  id serial PRIMARY KEY,
  email varchar(255) NOT NULL UNIQUE,
  password_hash varchar(255),
  google_id varchar(255) UNIQUE,
  tier varchar(10) NOT NULL DEFAULT 'free',
  refresh_token varchar(255),
  stripe_customer_id varchar(255),
  stripe_subscription_id varchar(255),
  stripe_subscription_status varchar(50),
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX users_stripe_customer_idx ON users (stripe_customer_id);

CREATE TABLE portfolios (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name varchar(255) NOT NULL,
  is_active boolean NOT NULL DEFAULT false,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX portfolios_user_idx ON portfolios (user_id);

CREATE TABLE portfolio_stocks (
  id varchar(36) PRIMARY KEY,
  portfolio_id integer NOT NULL REFERENCES portfolios(id) ON DELETE CASCADE,
  code varchar(50) NOT NULL,
  shares double precision NOT NULL,
  cost_basis double precision NOT NULL,
  asset_type varchar(10)
);

CREATE TABLE histories (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  portfolio_id integer NOT NULL REFERENCES portfolios(id) ON DELETE CASCADE,
  dates jsonb NOT NULL DEFAULT '[]',
  stocks jsonb NOT NULL DEFAULT '{}',
  portfolio_snapshots jsonb NOT NULL DEFAULT '[]',
  names jsonb NOT NULL DEFAULT '{}',
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX histories_user_portfolio_idx ON histories (user_id, portfolio_id);

CREATE TABLE quote_cache (
  id serial PRIMARY KEY,
  code varchar(50) NOT NULL,
  asset_type varchar(10) NOT NULL,
  date varchar(10) NOT NULL,
  quote jsonb NOT NULL,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX quote_cache_code_date_idx ON quote_cache (code, date);
CREATE INDEX quote_cache_date_idx ON quote_cache (date);
