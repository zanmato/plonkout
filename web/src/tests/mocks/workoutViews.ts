/**
 * The fake backend's read only views over stored workouts: the light list of
 * the Log tab, an exercise's history and the rep max records. They follow
 * server/internal/workout/summary.go and server/internal/exercise/history.go.
 */
import type {
  ExerciseRecords,
  ExerciseSummary,
  History,
  Records,
  RepRecord,
  TopSet,
  Workout,
  WorkoutExercise,
  WorkoutPage,
  WorkoutSet,
  WorkoutSummary,
} from "@/api/gen/types.gen";

const time = (value: string) => new Date(value).getTime();
const key = (name: string) => name.trim().toLowerCase();

/** Newest first, ties broken by id like the server's keyset */
function newestFirst(a: Workout, b: Workout): number {
  return time(b.started) - time(a.started) || (b.id < a.id ? -1 : b.id > a.id ? 1 : 0);
}

/** Groups sets for their top set: left or right, empty for sets of both arms or no arm */
export function armKey(arm: string): "" | "left" | "right" {
  return arm === "left" || arm === "right" ? arm : "";
}

/** The arms a set counts for in records, like workout.RecordArms */
export function recordArms(arm: string): ("" | "left" | "right")[] {
  return arm === "left" || arm === "right" ? [arm] : ["", "left", "right"];
}

/** Whether an earlier set of this arm counts for a record of the given arm */
const countsFor = (setArm: string, arm: string) => setArm === "" || setArm === "both" || setArm === arm;

const isWorking = (set: WorkoutSet) => set.type !== "warmup";

function isLogged(set: WorkoutSet): boolean {
  return (
    (set.weight ?? 0) > 0 ||
    (set.reps ?? 0) > 0 ||
    (set.distance ?? 0) > 0 ||
    /[1-9]/.test(set.time || "")
  );
}

/** Seconds of a logged time, like workout.Seconds */
export function seconds(text: string): number {
  const value = text.trim().toLowerCase();
  if (!value) return 0;
  if (value.includes(":")) {
    let total = 0;
    for (const part of value.split(":")) {
      const n = Number(part.trim());
      if (Number.isNaN(n)) return 0;
      total = total * 60 + Math.trunc(n);
    }
    return total;
  }
  if (!Number.isNaN(Number(value))) return Math.trunc(Number(value));
  let total = 0;
  for (const match of value.matchAll(/([\d.]+)\s*(h|m|s)/g)) {
    total += Math.trunc(Number(match[1]) * { h: 3600, m: 60, s: 1 }[match[2] as "h" | "m" | "s"]);
  }
  return total;
}

function rank(exercise: WorkoutExercise, set: WorkoutSet): [number, number] {
  if (exercise.type === "cardio") return [set.distance ?? 0, seconds(set.time)];
  if (exercise.displayType === "time") return [seconds(set.time), set.weight ?? 0];
  return [set.weight ?? 0, set.reps ?? 0];
}

function summarize(exercise: WorkoutExercise): ExerciseSummary {
  const best = new Map<string, WorkoutSet>();
  let sets = 0;
  let volume = 0;
  let totalSeconds = 0;
  let totalDistance = 0;
  for (const set of exercise.sets) {
    if (!isWorking(set) || !isLogged(set)) continue;
    sets++;
    volume += (set.weight ?? 0) * (set.reps ?? 0);
    totalSeconds += seconds(set.time);
    totalDistance += set.distance ?? 0;
    const arm = armKey(set.arm);
    const current = best.get(arm);
    if (!current) {
      best.set(arm, set);
      continue;
    }
    const [a0, a1] = rank(exercise, set);
    const [b0, b1] = rank(exercise, current);
    if (a0 > b0 || (a0 === b0 && a1 > b1)) best.set(arm, set);
  }
  const topSets: TopSet[] = (["", "left", "right"] as const)
    .filter((arm) => best.has(arm))
    .map((arm) => {
      const set = best.get(arm)!;
      return {
        arm,
        weight: set.weight,
        reps: set.reps,
        time: set.time,
        distance: set.distance,
        record: false,
      };
    });
  return {
    ...(exercise.exerciseId ? { exerciseId: exercise.exerciseId } : {}),
    name: exercise.name,
    muscleGroup: exercise.muscleGroup,
    type: exercise.type,
    displayType: exercise.displayType,
    singleArm: exercise.singleArm,
    intensity: exercise.intensity,
    sets,
    volume,
    totalSeconds,
    totalDistance,
    topSets,
  };
}

/**
 * Whether a set beats every earlier working set of the exercise and arm with
 * as many reps or more. A set of both arms or no arm is one when it is for any
 * arm it counts for. A first time is not a record.
 */
function isRecord(workouts: Workout[], name: string, top: TopSet, started: string): boolean {
  const weight = top.weight ?? 0;
  const reps = top.reps ?? 0;
  if (weight <= 0 || reps <= 0) return false;
  const earlier = workouts
    .filter((w) => time(w.started) < time(started))
    .flatMap((w) => w.exercises.filter((e) => key(e.name) === key(name)))
    .flatMap((e) => e.sets.filter(isWorking));
  return recordArms(top.arm).some((arm) => {
    const before = earlier.filter((s) => countsFor(s.arm, arm));
    return (
      before.some((s) => (s.weight ?? 0) > 0 && (s.reps ?? 0) > 0) &&
      !before.some((s) => (s.reps ?? 0) >= reps && (s.weight ?? 0) >= weight)
    );
  });
}

const encodeCursor = (w: Workout) => btoa(`${w.started}|${w.id}`);

function decodeCursor(cursor: string): { started: string; id: string } | null {
  try {
    const [started, id] = atob(cursor).split("|");
    if (!started || !id || Number.isNaN(time(started))) return null;
    return { started, id };
  } catch {
    return null;
  }
}

export interface PageQuery {
  from?: string | null;
  to?: string | null;
  cursor?: string | null;
  limit?: number;
  /** false leaves the record flags unset, like records=false */
  records?: boolean;
}

/** A page of workouts in brief, or null for a cursor this list never gave out */
export function workoutPage(workouts: Workout[], query: PageQuery): WorkoutPage | null {
  let list = workouts
    .filter((w) => !query.from || time(w.started) >= time(query.from))
    .filter((w) => !query.to || time(w.started) < time(query.to))
    .sort(newestFirst);
  if (query.cursor) {
    const after = decodeCursor(query.cursor);
    if (!after) return null;
    list = list.filter(
      (w) =>
        time(w.started) < time(after.started) ||
        (time(w.started) === time(after.started) && w.id < after.id),
    );
  }
  const limit = query.limit ?? 30;
  const page = list.slice(0, limit);
  const summaries: WorkoutSummary[] = page.map((w) => ({
    id: w.id,
    name: w.name,
    started: w.started,
    ended: w.ended,
    durationSeconds: w.ended ? Math.trunc((time(w.ended) - time(w.started)) / 1000) : null,
    exercises: w.exercises.map((exercise) => {
      const summary = summarize(exercise);
      if (query.records !== false) {
        for (const top of summary.topSets) {
          top.record = isRecord(workouts, exercise.name, top, w.started);
        }
      }
      return summary;
    }),
  }));
  return {
    workouts: summaries,
    ...(list.length > limit ? { next: encodeCursor(page.at(-1)!) } : {}),
  };
}

/** Every time the named exercises were logged, newest first */
export function exerciseHistory(workouts: Workout[], names: string[], excludeId: string | null): History[] {
  const sorted = [...workouts].sort(newestFirst).filter((w) => w.id !== excludeId);
  return names.map((name) => ({
    name,
    entries: sorted.flatMap((w) =>
      w.exercises
        .filter((e) => key(e.name) === key(name))
        .map((e) => ({
          workoutId: w.id,
          workoutName: w.name,
          started: w.started,
          intensity: e.intensity,
          sets: e.sets,
        })),
    ),
  }));
}

/** The calendar year of a moment in a time zone. Throws a RangeError for an unknown zone. */
export function yearIn(date: string, timeZone: string): number {
  return Number(new Intl.DateTimeFormat("en", { timeZone, year: "numeric" }).format(new Date(date)));
}

/** The standing rep max records, of a year in the time zone when one is given */
export function records(workouts: Workout[], year: number | null, timeZone = "UTC"): Records {
  type Tracked = ExerciseRecords & { standing: Map<string, Map<number, RepRecord>> };
  const exercises = new Map<string, Tracked>();
  const oldestFirst = [...workouts].sort((a, b) => -newestFirst(a, b));
  for (const w of oldestFirst) {
    for (const e of w.exercises) {
      let tracked = exercises.get(key(e.name));
      if (!tracked) {
        tracked = { name: e.name, singleArm: false, records: [], standing: new Map() };
        exercises.set(key(e.name), tracked);
      }
      for (const set of e.sets) {
        const weight = set.weight ?? 0;
        const reps = set.reps ?? 0;
        // Rep maxes come from regular sets and sets to failure, not drop sets
        if ((set.type !== "regular" && set.type !== "failure") || weight <= 0 || reps <= 0) continue;
        tracked.name = e.name;
        if (e.exerciseId) tracked.exerciseId = e.exerciseId;
        if (armKey(set.arm)) tracked.singleArm = true;
        for (const arm of recordArms(set.arm)) {
          const standing = tracked.standing.get(arm) ?? new Map<number, RepRecord>();
          tracked.standing.set(arm, standing);
          const beaten = [...standing.values()].every((r) => !(r.reps >= reps && r.weight >= weight));
          if (!beaten) continue;
          for (const [held, record] of standing) {
            if (held < reps && record.weight <= weight) standing.delete(held);
          }
          standing.set(reps, { reps, arm, weight, date: w.started, workoutId: w.id });
        }
      }
    }
  }

  const years = new Set<number>();
  const out: ExerciseRecords[] = [];
  for (const tracked of exercises.values()) {
    // Per arm for one arm exercises, as a whole for the rest
    let all = [...tracked.standing]
      .filter(([arm]) => (arm !== "") === tracked.singleArm)
      .flatMap(([, standing]) => [...standing.values()]);
    all.forEach((r) => years.add(yearIn(r.date, timeZone)));
    if (year) {
      const thatYear = new Set(
        all.filter((r) => yearIn(r.date, timeZone) === year).map((r) => r.reps),
      );
      all = all.filter((r) => thatYear.has(r.reps));
    }
    if (all.length === 0) continue;
    all.sort((a, b) => a.reps - b.reps || a.arm.localeCompare(b.arm));
    const { standing: _standing, ...exercise } = tracked;
    out.push({ ...exercise, records: all });
  }
  out.sort((a, b) => key(a.name).localeCompare(key(b.name)));
  return { years: [...years].sort((a, b) => b - a), exercises: out };
}
