BEGIN;
-- Which marketing-site button sent the visitor to the app. Values are validated by the API.
ALTER TABLE analytics_events ADD COLUMN IF NOT EXISTS label varchar(30);
COMMIT;
