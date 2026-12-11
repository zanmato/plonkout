/**
 * Set types, set durations and the warm up ramp of the workout editor.
 */
import type { SetType, WorkoutSet } from "@/types/domain";

export const SET_TYPES: readonly SetType[] = ["regular", "warmup", "failure", "drop"];

/** The letter on a set's badge, regular sets show their number instead */
export const SET_TYPE_LETTER: Record<SetType, string> = {
  regular: "",
  warmup: "W",
  failure: "F",
  drop: "D",
};

/** Badge colors per set type, light and dark alike */
export const SET_TYPE_CLASS: Record<SetType, string> = {
  regular: "bg-purple-400 text-black",
  warmup: "bg-orange-500 text-white",
  failure: "bg-red-500 text-white",
  drop: "bg-sky-300 text-black",
};

/** Whether a set counts toward the numbered working sets */
export function isNumberedSet(set: Pick<WorkoutSet, "type">): boolean {
  return set.type === "regular" || set.type === "failure" || !set.type;
}

/**
 * Seconds in a duration written as s, m:ss or h:mm:ss. Null when it is not
 * one.
 */
export function parseDuration(text: string | null | undefined): number | null {
  const value = (text ?? "").trim();
  if (!/^\d+(:\d{1,2}){0,2}$/.test(value)) return null;
  return value.split(":").reduce((total, part) => total * 60 + Number(part), 0);
}

/** Seconds as m:ss, or h:mm:ss from an hour */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** Share of the top weight and reps of each warm up step, by number of steps */
const RAMPS: Record<number, [number, number][]> = {
  3: [
    [0.5, 8],
    [0.7, 4],
    [0.85, 2],
  ],
  4: [
    [0.4, 8],
    [0.6, 5],
    [0.75, 3],
    [0.9, 1],
  ],
  5: [
    [0.35, 10],
    [0.5, 6],
    [0.65, 4],
    [0.8, 2],
    [0.9, 1],
  ],
  6: [
    [0.3, 12],
    [0.45, 8],
    [0.6, 5],
    [0.7, 3],
    [0.8, 2],
    [0.92, 1],
  ],
};

export const WARMUP_STEP_COUNTS = [3, 4, 5, 6] as const;

export interface WarmupStep {
  /** Share of the working weight, 0 to 1 */
  share: number;
  weight: number;
  reps: number;
  /** The arm a single arm exercise warms up, "both" when it warms both at once */
  arm?: WorkoutSet["arm"];
}

/**
 * The warm up steps up to a working weight, each rounded to the increment
 * the exercise is loaded in, below the working weight and never below one
 * increment.
 */
export function warmupSteps(
  workingWeight: number,
  count: number,
  increment: number,
  arm?: WorkoutSet["arm"],
): WarmupStep[] {
  const ramp = RAMPS[count] ?? RAMPS[4]!;
  return ramp.map(([share, reps]) => {
    const rounded = Math.round((workingWeight * share) / increment) * increment;
    // A warm up stays under the working weight, at least one step below it
    const capped = Math.min(rounded, workingWeight - increment);
    // Rounded to the increment's own decimals, so 2.5 steps stay exact
    const weight = Math.max(increment, Number(capped.toFixed(2)));
    return arm === undefined ? { share, weight, reps } : { share, weight, reps, arm };
  });
}

/**
 * The smallest step the exercise's weights are loaded in. The weights it was
 * logged with tell, e.g. dumbbells by 2 kg or plates by 2.5. Without a
 * telling history it is 2.5 kg (5 lbs) for a heavy lift and 1 for a light one.
 */
export function weightIncrement(weights: number[], unit: string, workingWeight: number): number {
  const logged = weights.filter((weight) => weight > 0);
  const candidates = unit === "lbs" ? [5, 2.5, 1] : [2.5, 2, 1.25, 1, 0.5];
  const multiple = (weight: number, step: number) => Math.abs(weight / step - Math.round(weight / step)) < 1e-6;
  // Only a step that is not simply a whole number tells the plates apart
  if (logged.length >= 3) {
    const fit = candidates.find((step) => logged.every((weight) => multiple(weight, step)));
    if (fit) return fit;
  }
  if (unit === "lbs") return workingWeight >= 45 ? 5 : 2.5;
  return workingWeight >= 40 ? 2.5 : 1;
}

/**
 * Where a warm up of a weight goes among an exercise's sets: with the warm
 * ups before the first working set, lighter ones first. Given an arm, among
 * that arm's warm ups, and after the other arm's when it has none yet.
 */
export function warmupInsertIndex(sets: WorkoutSet[], weight: number, arm?: WorkoutSet["arm"]): number {
  let index = 0;
  let afterOwn = -1;
  while (index < sets.length && sets[index]!.type === "warmup") {
    const set = sets[index]!;
    if (arm === undefined || (set.arm ?? "") === arm) {
      if ((set.weight ?? 0) > weight) return index;
      afterOwn = index + 1;
    }
    index++;
  }
  return afterOwn < 0 ? index : afterOwn;
}

/** Index of the warm up set logged for a step, of the step's arm if it has one, or -1 */
export function findWarmup(sets: WorkoutSet[], step: Pick<WarmupStep, "weight" | "reps" | "arm">): number {
  return sets.findIndex(
    (set) =>
      set.type === "warmup" &&
      Number(set.weight) === step.weight &&
      Number(set.reps) === step.reps &&
      (step.arm === undefined || (set.arm ?? "") === step.arm),
  );
}

/**
 * Whether a set is logged: ticked off as done, or, without a plan target,
 * filled in with weight and reps, or a time for a hold. A set with a target
 * waits for "As planned" or its tick, since the target only shows as a hint.
 */
export function isLogged(set: WorkoutSet, displayType: "reps" | "time"): boolean {
  if (set.done) return true;
  if (set.targetId) return false;
  if (displayType === "time") return Boolean(set.time);
  const has = (value: unknown) => value !== null && value !== undefined && value !== "";
  return has(set.weight) && has(set.reps) && Number(set.reps) > 0;
}

/**
 * The warm ups at the start of an exercise that are logged, which fold into
 * one summary row. A warm up still being filled in stays open.
 * @param editing - Index of a set being typed in, which stays open until left
 */
export function foldedWarmups(sets: WorkoutSet[], displayType: "reps" | "time" = "reps", editing = -1): number[] {
  const folded: number[] = [];
  for (let i = 0; i < sets.length && sets[i]!.type === "warmup"; i++) {
    if (i !== editing && isLogged(sets[i]!, displayType)) folded.push(i);
  }
  return folded;
}
