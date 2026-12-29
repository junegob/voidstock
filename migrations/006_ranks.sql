-- Mastery Rank and intrinsics, as the person enters them. Rank 0 is not stored.
CREATE TABLE ranks (
  account_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  name text NOT NULL,
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 40),
  PRIMARY KEY (account_id, name)
);
-- Levelled to 40, for the few weapons and Necramechs that go that far.
ALTER TABLE progress ADD COLUMN maxed boolean NOT NULL DEFAULT false;
