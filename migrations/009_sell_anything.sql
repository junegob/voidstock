-- Sales of things Voidstock has no data on, like mods and arcanes. They have a name instead of an id.
ALTER TABLE sales ALTER COLUMN item_id DROP NOT NULL;
ALTER TABLE sales ADD COLUMN item_name text CHECK (length(item_name) BETWEEN 1 AND 120);
ALTER TABLE sales ADD CHECK ((item_id IS NULL) <> (item_name IS NULL));
