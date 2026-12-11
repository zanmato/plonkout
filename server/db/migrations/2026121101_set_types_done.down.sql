ALTER TABLE workout_sets DROP COLUMN done;
-- Failure and drop sets were working sets, which is what regular means.
UPDATE workout_sets SET type = 'regular' WHERE type IN ('failure', 'drop');
ALTER TABLE workout_sets DROP CONSTRAINT workout_sets_type_check;
ALTER TABLE workout_sets ADD CONSTRAINT workout_sets_type_check
  CHECK (type IN ('regular', 'warmup'));
