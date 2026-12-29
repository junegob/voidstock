-- The Mastery Rank is calculated from what is marked, so what people entered is no longer needed.
DELETE FROM ranks WHERE name = 'Mastery Rank';
