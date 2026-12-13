-- A set lifted at the nearest weight the gym has to its planned weight, e.g.
-- 36.25 on a stack for a planned 37.5. It counts as meeting the target.
ALTER TABLE workout_sets ADD COLUMN nearest boolean NOT NULL DEFAULT false;
