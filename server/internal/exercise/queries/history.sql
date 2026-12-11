-- History and records of exercises, keyed by lower(name) like the statistics.

-- name: HistoryEntries :many
-- Every time the exercises were logged, newest first.
SELECT lower(we.name)::text AS key, we.id AS workout_exercise_id, we.intensity,
       w.id AS workout_id, w.name AS workout_name, w.started
FROM workout_exercises we
JOIN workouts w ON w.id = we.workout_id
WHERE lower(we.name) = ANY(sqlc.arg(names)::text[])
  AND (sqlc.narg(exclude_id)::uuid IS NULL OR w.id <> sqlc.narg(exclude_id))
ORDER BY w.started DESC, w.id DESC, we.position;

-- name: HistorySets :many
SELECT * FROM workout_sets
WHERE workout_exercise_id = ANY(sqlc.arg(workout_exercise_ids)::uuid[])
ORDER BY workout_exercise_id, position;

-- name: WeightedWorkingSets :many
-- Every working set (regular or to failure, not warm ups or drop sets) with a
-- weight and reps, oldest first, for the records.
SELECT lower(we.name)::text AS key, we.name, we.exercise_id, ws.arm,
       ws.weight::float8 AS weight, ws.reps::int AS reps, w.id AS workout_id, w.started
FROM workout_sets ws
JOIN workout_exercises we ON we.id = ws.workout_exercise_id
JOIN workouts w ON w.id = we.workout_id
WHERE ws.type IN ('regular', 'failure') AND ws.weight > 0 AND ws.reps > 0
ORDER BY w.started, w.id, we.position, ws.position;
