-- Completed missions and junctions: 1 is normal, 2 is normal and the Steel Path. What is not done is not stored.
CREATE TABLE missions (
  account_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  node text NOT NULL,
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 2),
  PRIMARY KEY (account_id, node)
);
