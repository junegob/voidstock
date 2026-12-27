ALTER TABLE progress ADD COLUMN helminth boolean NOT NULL DEFAULT false;

-- Sirius and Orion are one warframe, but were listed twice. What was marked on either now counts for both.
INSERT INTO progress (account_id, ref, crafted, mastered, goal)
SELECT account_id, '/Lotus/Powersuits/SiriusOrion/SiriusSuit', crafted, mastered, goal
FROM progress WHERE ref = '/Lotus/Powersuits/SiriusOrion/OrionSuit'
ON CONFLICT (account_id, ref) DO UPDATE SET
  crafted = progress.crafted OR excluded.crafted,
  mastered = progress.mastered OR excluded.mastered,
  goal = progress.goal OR excluded.goal;
DELETE FROM progress WHERE ref = '/Lotus/Powersuits/SiriusOrion/OrionSuit';
