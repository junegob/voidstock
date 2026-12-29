-- The Grimoire was listed twice. Marks on the copy nobody can own go to the real one.
INSERT INTO progress (account_id, ref, crafted, mastered, goal)
SELECT account_id, '/Lotus/Weapons/Tenno/Grimoire/TnGrimoire', crafted, mastered, goal
FROM progress WHERE ref = '/Lotus/Weapons/Tenno/Grimoire/TnDoppelgangerGrimoire'
ON CONFLICT (account_id, ref) DO UPDATE SET
  crafted = progress.crafted OR excluded.crafted,
  mastered = progress.mastered OR excluded.mastered,
  goal = progress.goal OR excluded.goal;
DELETE FROM progress WHERE ref = '/Lotus/Weapons/Tenno/Grimoire/TnDoppelgangerGrimoire';
