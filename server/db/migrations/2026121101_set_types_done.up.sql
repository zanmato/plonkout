-- Sets can be done to failure or as a drop set, and remember whether they were
-- ticked off as done, so the live workout survives a reload.
ALTER TABLE workout_sets DROP CONSTRAINT workout_sets_type_check;
ALTER TABLE workout_sets ADD CONSTRAINT workout_sets_type_check
  CHECK (type IN ('regular', 'warmup', 'failure', 'drop'));
ALTER TABLE workout_sets ADD COLUMN done boolean NOT NULL DEFAULT false;
