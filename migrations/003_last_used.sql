-- When a relic was last opened, to list the current ones first.
ALTER TABLE relics ADD COLUMN used_at timestamptz;
-- When a number was last confirmed, to show how old it is. Unknown for what was entered before.
ALTER TABLE resources ADD COLUMN updated_at timestamptz;
