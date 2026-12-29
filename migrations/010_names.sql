-- The name people choose. Null until they did, which is the first thing they are asked.
ALTER TABLE accounts ADD COLUMN name text CHECK (name ~ '^[A-Za-z0-9_.-]{2,32}$');
CREATE UNIQUE INDEX accounts_name ON accounts (lower(name));
-- When it was changed in the last 30 days, because that is limited.
ALTER TABLE accounts ADD COLUMN name_changes timestamptz[] NOT NULL DEFAULT '{}';
