-- The import from the old local only app is gone, and with it the IndexedDB
-- ids that made an import repeatable. Dropping a column drops the unique
-- constraints it is in.
ALTER TABLE workouts DROP COLUMN legacy_id;
ALTER TABLE templates DROP COLUMN legacy_id;
