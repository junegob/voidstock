-- Blueprints and parts of what is not a prime. ref is the game's own name.
CREATE TABLE gear (
  account_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  ref text NOT NULL,
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99999),
  PRIMARY KEY (account_id, ref)
);
-- A few such parts were listed as resources before.
INSERT INTO gear (account_id, ref, quantity)
SELECT account_id, ref, least(quantity, 99999) FROM resources WHERE ref LIKE '/Lotus/Types/Recipes/%' OR ref ~ '/Mechs/\w+(Chassis|Engine|Systems|WeaponPod|Barrel|Receiver|Stock)Item$';
DELETE FROM resources WHERE ref LIKE '/Lotus/Types/Recipes/%' OR ref ~ '/Mechs/\w+(Chassis|Engine|Systems|WeaponPod|Barrel|Receiver|Stock)Item$';
