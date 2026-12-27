BEGIN;

-- Daily counters only: no visitor, account, session, IP or event timestamps.
CREATE TABLE IF NOT EXISTS analytics_page_views (
  day date NOT NULL,
  surface varchar(10) NOT NULL CHECK (surface IN ('site', 'web')),
  page varchar(80) NOT NULL,
  page_views integer NOT NULL DEFAULT 0 CHECK (page_views >= 0),
  PRIMARY KEY (day, surface, page)
);
GRANT ALL ON TABLE analytics_page_views TO folioma_app;

ALTER TABLE analytics_settings
  ADD COLUMN IF NOT EXISTS page_views_started_at timestamptz NOT NULL DEFAULT now();

COMMIT;
