-- Shared data from other sites. One row per answer, so that everyone uses the same copy.
CREATE TABLE catalog (
  key text PRIMARY KEY,
  data jsonb NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now()
);
-- The cheapest online offers per item: only platinum and quantity, never who sells.
CREATE TABLE prices (
  item_id text PRIMARY KEY,
  offers jsonb NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now()
);
-- Small pictures of prime sets, each fetched once.
CREATE TABLE pictures (
  file text PRIMARY KEY,
  type text NOT NULL,
  bytes bytea NOT NULL
);

CREATE TABLE accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  threshold integer NOT NULL DEFAULT 5 CHECK (threshold BETWEEN 0 AND 100000),
  market_name text CHECK (length(market_name) <= 60),
  imported_at timestamptz
);
-- Subject and name are encrypted, see scripts/seal.js.
CREATE TABLE identities (
  provider text NOT NULL CHECK (provider IN ('discord', 'google')),
  subject text NOT NULL,
  account_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  name text,
  PRIMARY KEY (provider, subject),
  UNIQUE (account_id, provider)
);
CREATE TABLE sessions (
  id_hash text PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_account ON sessions (account_id);

-- Everything below belongs to exactly one account and disappears with it.
CREATE TABLE parts (
  account_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  item_id text NOT NULL,
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99999),
  PRIMARY KEY (account_id, item_id)
);
-- ref is the game's own name for a warframe, weapon or companion.
CREATE TABLE progress (
  account_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  ref text NOT NULL,
  crafted boolean NOT NULL DEFAULT false,
  mastered boolean NOT NULL DEFAULT false,
  goal boolean NOT NULL DEFAULT false,
  PRIMARY KEY (account_id, ref)
);
CREATE TABLE relics (
  account_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  name text NOT NULL,
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99999),
  PRIMARY KEY (account_id, name)
);
CREATE TABLE resources (
  account_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  ref text NOT NULL,
  quantity bigint NOT NULL CHECK (quantity BETWEEN 1 AND 9999999999),
  PRIMARY KEY (account_id, ref)
);
CREATE TABLE trades (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('buy', 'sell')),
  item_id text,
  item_name text NOT NULL CHECK (length(item_name) BETWEEN 1 AND 120),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99999),
  platinum integer NOT NULL CHECK (platinum BETWEEN 0 AND 10000000),
  traded_on date NOT NULL,
  notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 500),
  -- What this trade did to the parts, {item id: change}. Undoing takes exactly this back.
  moved jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX trades_account ON trades (account_id, traded_on DESC);
CREATE TABLE sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  item_id text NOT NULL,
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99999),
  price integer NOT NULL CHECK (price BETWEEN 1 AND 100000),
  -- Set once sold.
  trade_id uuid UNIQUE REFERENCES trades ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sales_account ON sales (account_id);
CREATE TABLE rivens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  weapon text NOT NULL,
  rank smallint NOT NULL CHECK (rank BETWEEN 0 AND 8),
  rolls integer NOT NULL CHECK (rolls BETWEEN 0 AND 100000),
  stats jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX rivens_account ON rivens (account_id);
