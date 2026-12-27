-- Migration: Create normalized history tables
-- Run before deploying the new code

CREATE TABLE IF NOT EXISTS stock_prices (
  id SERIAL PRIMARY KEY,
  code VARCHAR(50) NOT NULL,
  date VARCHAR(10) NOT NULL,
  price DOUBLE PRECISION NOT NULL,
  name VARCHAR(255) NOT NULL,
  asset_type VARCHAR(10),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS stock_prices_code_date_idx ON stock_prices (code, date);
CREATE INDEX IF NOT EXISTS stock_prices_date_idx ON stock_prices (date);

CREATE TABLE IF NOT EXISTS portfolio_snapshots (
  id SERIAL PRIMARY KEY,
  portfolio_id INTEGER NOT NULL REFERENCES portfolios(id) ON DELETE CASCADE,
  date VARCHAR(10) NOT NULL,
  total_value DOUBLE PRECISION NOT NULL,
  total_cost DOUBLE PRECISION NOT NULL,
  gain_loss_pct DOUBLE PRECISION NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS portfolio_snapshots_pid_date_idx ON portfolio_snapshots (portfolio_id, date);

CREATE TABLE IF NOT EXISTS portfolio_stock_snapshots (
  id SERIAL PRIMARY KEY,
  portfolio_id INTEGER NOT NULL REFERENCES portfolios(id) ON DELETE CASCADE,
  portfolio_stock_id VARCHAR(36) NOT NULL,
  code VARCHAR(50) NOT NULL,
  date VARCHAR(10) NOT NULL,
  value DOUBLE PRECISION NOT NULL,
  gain_pct DOUBLE PRECISION NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS pss_stockid_date_idx ON portfolio_stock_snapshots (portfolio_stock_id, date);
CREATE INDEX IF NOT EXISTS pss_portfolio_date_idx ON portfolio_stock_snapshots (portfolio_id, date);
