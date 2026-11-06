-- Public market data cache, shared by the whole installation and apart from private finances.
-- No table here has a tenant, owner, quantity, cost or free text from a person: rows are keyed by
-- provider and symbol, and every column is constrained to what the provider publishes. Being
-- public, prices stay legible (D-36 ciphers the person's financial values, not exchange quotes).
CREATE SCHEMA vintilha_market AUTHORIZATION vintilha_migrator;
REVOKE ALL ON SCHEMA vintilha_market FROM PUBLIC;
GRANT USAGE ON SCHEMA vintilha_market TO vintilha_web;

-- Latest quote answered per symbol. Kept after a later "not found", so a figure already shown can
-- still be shown as stale instead of disappearing.
CREATE TABLE vintilha_market.quotes (
  source text NOT NULL CHECK (source ~ '^[a-z][a-z0-9-]{0,30}$'),
  symbol text NOT NULL CHECK (symbol ~ '^[A-Z0-9]{3,12}$'),
  answered_symbol text NOT NULL CHECK (answered_symbol ~ '^[A-Z0-9]{3,12}$'),
  name text CHECK (length(name) <= 160 AND name !~ '[[:cntrl:]]'),
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  price numeric NOT NULL CHECK (price > 0 AND scale(price) <= 6),
  previous_close numeric CHECK (previous_close > 0 AND scale(previous_close) <= 6),
  change_percent numeric CHECK (scale(change_percent) <= 4),
  market_time timestamptz NOT NULL,
  fetched_at timestamptz NOT NULL,
  PRIMARY KEY (source, symbol)
);

-- Daily sessions, accumulated across refreshes: history fetched once is read again without the
-- provider, beyond the window the plan returns. Upserted, never deleted by the runtime.
CREATE TABLE vintilha_market.daily_prices (
  source text NOT NULL CHECK (source ~ '^[a-z][a-z0-9-]{0,30}$'),
  symbol text NOT NULL CHECK (symbol ~ '^[A-Z0-9]{3,12}$'),
  trade_date date NOT NULL,
  close numeric NOT NULL CHECK (close > 0 AND scale(close) <= 6),
  adjusted_close numeric CHECK (adjusted_close > 0 AND scale(adjusted_close) <= 6),
  fetched_at timestamptz NOT NULL,
  PRIMARY KEY (source, symbol, trade_date)
);

-- When each kind of data was last asked and what the provider said. A "not found" is remembered
-- so the same symbol is not asked again before it expires. `series_from` starts a new daily
-- series when the provider re-adjusted it: older sessions stay stored, no longer joined to it.
CREATE TABLE vintilha_market.lookups (
  source text NOT NULL CHECK (source ~ '^[a-z][a-z0-9-]{0,30}$'),
  symbol text NOT NULL CHECK (symbol ~ '^[A-Z0-9]{3,12}$'),
  kind text NOT NULL CHECK (kind IN ('quote', 'daily')),
  outcome text NOT NULL CHECK (outcome IN ('found', 'not-found')),
  checked_at timestamptz NOT NULL,
  series_from date,
  CHECK (kind = 'daily' OR series_from IS NULL),
  PRIMARY KEY (source, symbol, kind)
);

-- Only the web asks the provider today. No DELETE or TRUNCATE: a refresh adds and updates.
GRANT SELECT, INSERT, UPDATE ON vintilha_market.quotes, vintilha_market.daily_prices,
  vintilha_market.lookups TO vintilha_web;
