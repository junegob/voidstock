-- Profiles are private until somebody changes that. `shown` says what a public one contains, see src/lib/sharing.ts.
-- What is for sale has to be chosen on top.
ALTER TABLE accounts ADD COLUMN public boolean NOT NULL DEFAULT false;
ALTER TABLE accounts ADD COLUMN shown text[] NOT NULL DEFAULT '{inventory,relics,rivens,progress,goals}'
  CHECK (shown <@ ARRAY['inventory', 'relics', 'rivens', 'progress', 'goals', 'sales']);
CREATE INDEX accounts_public ON accounts (last_seen_at DESC) WHERE public;
