/**
 * How a plan's exercises went against their targets, session by session, for
 * the progress view in Plan. Everything comes from the plan as loaded with
 * its actuals, so nothing more is fetched per exercise.
 */
import type { ActualSet, PlannedSession } from "@/types/domain";

export interface ProgressExercise {
  exerciseId: string;
  name: string;
}

/** completed and met, completed and short, skipped, the next one, or later */
export type ProgressState = "met" | "short" | "skipped" | "next" | "planned";

export interface ProgressPoint {
  sessionId: string;
  /** "W6A" for a numbered session, else its label */
  label: string;
  /** The heaviest weight the session's targets ask for */
  planned: number | null;
  /** The heaviest working set logged, for the dominant arm on a single arm exercise */
  best: { weight: number; reps: number | null } | null;
  state: ProgressState;
}

/** The plan's exercises that have a weight to follow, in plan order */
export function progressExercises(sessions: readonly PlannedSession[]): ProgressExercise[] {
  const seen = new Map<string, ProgressExercise>();
  for (const session of sessions) {
    for (const planned of session.exercises) {
      if (seen.has(planned.exerciseId)) continue;
      if (!planned.targets.some((target) => target.weight !== null)) continue;
      seen.set(planned.exerciseId, { exerciseId: planned.exerciseId, name: planned.exercise });
    }
  }
  return [...seen.values()];
}

export function shortLabel(session: Pick<PlannedSession, "week" | "day" | "label">): string {
  return session.week !== null ? `W${session.week}${session.day ?? ""}` : session.label;
}

/** The heaviest working set, the one with more reps on a tie */
function bestSet(sets: readonly ActualSet[]): ProgressPoint["best"] {
  let best: ProgressPoint["best"] = null;
  for (const set of sets) {
    if (set.type === "warmup" || set.weight === null || set.weight <= 0) continue;
    if (!best || set.weight > best.weight || (set.weight === best.weight && (set.reps ?? 0) > (best.reps ?? 0))) {
      best = { weight: set.weight, reps: set.reps };
    }
  }
  return best;
}

/** One exercise across the sessions that plan it, in plan order */
export function exerciseProgress(sessions: readonly PlannedSession[], exerciseId: string): ProgressPoint[] {
  let nextFound = false;
  const points: ProgressPoint[] = [];
  for (const session of sessions) {
    const planned = session.exercises.find((exercise) => exercise.exerciseId === exerciseId);
    if (!planned) continue;
    const weights = planned.targets.map((target) => target.weight).filter((weight) => weight !== null);
    const comparison = session.comparison?.exercises.find((exercise) => exercise.plannedExerciseId === planned.id);

    let state: ProgressState = "planned";
    let best: ProgressPoint["best"] = null;
    if (session.status === "skipped") {
      state = "skipped";
    } else if (session.status === "completed" && comparison) {
      best = bestSet([...comparison.targets.flatMap((target) => target.sets), ...comparison.extraSets]);
      state = comparison.targets.every((target) => target.met) ? "met" : "short";
    } else if (!nextFound) {
      nextFound = true;
      state = "next";
    }
    points.push({
      sessionId: session.id,
      label: shortLabel(session),
      planned: weights.length ? Math.max(...weights) : null,
      best,
      state,
    });
  }
  return points;
}
