-- A target can be for one arm only, e.g. "left arm only" while the right one
-- heals. Empty means the exercise's usual arms.
ALTER TABLE planned_targets
  ADD COLUMN arm text NOT NULL DEFAULT '' CHECK (arm IN ('', 'left', 'right'));
