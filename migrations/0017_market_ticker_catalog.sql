-- A complete, shared snapshot of public ticker identity. Prices from the catalog response are
-- deliberately not stored here; quotes continue through the separate market cache.
GRANT USAGE ON SCHEMA vintilha_market TO vintilha_worker;

CREATE TABLE vintilha_market.ticker_catalog (
  source text NOT NULL CHECK (source ~ '^[a-z][a-z0-9-]{0,30}$'),
  symbol text NOT NULL CHECK (symbol ~ '^[A-Z0-9]{3,12}$'),
  name text CHECK (length(name) <= 160 AND name !~ '[[:cntrl:]]'),
  category text NOT NULL CHECK (category IN ('stock','unit','fii','etf','bdr','fund','other')),
  is_active boolean NOT NULL,
  last_seen_at timestamptz NOT NULL,
  PRIMARY KEY (source, symbol)
);
CREATE INDEX ticker_catalog_active_symbol
  ON vintilha_market.ticker_catalog (source, symbol) WHERE is_active;
CREATE INDEX ticker_catalog_active_name
  ON vintilha_market.ticker_catalog (source, lower(name)) WHERE is_active AND name IS NOT NULL;

CREATE TABLE vintilha_market.ticker_catalog_sync (
  source text PRIMARY KEY CHECK (source ~ '^[a-z][a-z0-9-]{0,30}$'),
  last_attempt_at timestamptz,
  last_success_at timestamptz,
  next_attempt_at timestamptz NOT NULL DEFAULT '-infinity'::timestamptz,
  lease_until timestamptz,
  lease_token uuid,
  active_count integer NOT NULL DEFAULT 0 CHECK (active_count >= 0),
  last_failure_code text CHECK (last_failure_code IN (
    'authentication','plan-restricted','rate-limited','provider-unavailable',
    'invalid-response','timeout','network'
  )),
  CHECK (lease_until IS NULL OR last_attempt_at IS NOT NULL),
  CHECK ((lease_until IS NULL) = (lease_token IS NULL))
);

GRANT SELECT ON vintilha_market.ticker_catalog,
  vintilha_market.ticker_catalog_sync TO vintilha_web;
GRANT SELECT, INSERT, UPDATE ON vintilha_market.ticker_catalog,
  vintilha_market.ticker_catalog_sync TO vintilha_worker;
