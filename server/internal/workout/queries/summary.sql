-- The light list of the Log tab: a page of workouts and, for the top sets on
-- it, whether each one set a record.

-- name: ListWorkoutPage :many
-- Newest first. The cursor is the (started, id) of the last workout of the
-- previous page, so workouts started at the same moment are not skipped.
SELECT id, name, started, ended FROM workouts
WHERE (sqlc.narg(before_started)::timestamptz IS NULL
       OR (started, id) < (sqlc.narg(before_started)::timestamptz, sqlc.narg(before_id)::uuid))
  AND (sqlc.narg(from_time)::timestamptz IS NULL OR started >= sqlc.narg(from_time))
  AND (sqlc.narg(to_time)::timestamptz IS NULL OR started < sqlc.narg(to_time))
ORDER BY started DESC, id DESC
LIMIT sqlc.arg(max_rows)::int;

-- name: RecordSets :many
-- The candidates that beat every earlier working set of the same exercise and
-- arm done for as many reps or more. A candidate's arm is left, right or
-- empty. Sets of both arms or of no arm count for every arm, like the editor's
-- arm compatibility. A first time is not a record, so there must be an earlier
-- set for that arm at all. The arrays are parallel, one candidate per index.
-- Answers with the 1 based indexes of the candidates that are records.
SELECT i::int AS idx
FROM generate_subscripts(sqlc.arg(names)::text[], 1) AS i
WHERE EXISTS (
  SELECT 1
  FROM workout_sets ws
  JOIN workout_exercises we ON we.id = ws.workout_exercise_id
  JOIN workouts w ON w.id = we.workout_id
  WHERE lower(we.name) = (sqlc.arg(names)::text[])[i]
    AND w.started < (sqlc.arg(started)::timestamptz[])[i]
    AND ws.type <> 'warmup'
    AND ws.weight > 0 AND ws.reps > 0
    AND (ws.arm IN ('', 'both') OR ws.arm = (sqlc.arg(arms)::text[])[i])
) AND NOT EXISTS (
  SELECT 1
  FROM workout_sets ws
  JOIN workout_exercises we ON we.id = ws.workout_exercise_id
  JOIN workouts w ON w.id = we.workout_id
  WHERE lower(we.name) = (sqlc.arg(names)::text[])[i]
    AND w.started < (sqlc.arg(started)::timestamptz[])[i]
    AND ws.type <> 'warmup'
    AND (ws.arm IN ('', 'both') OR ws.arm = (sqlc.arg(arms)::text[])[i])
    AND ws.reps >= (sqlc.arg(reps)::int[])[i]
    AND ws.weight >= (sqlc.arg(weights)::float8[])[i]
);
