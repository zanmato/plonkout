import { ref, computed, shallowRef, watch, type Ref } from "vue";
import { getExerciseHistory, getSetting } from "@/api/data";
import {
  buildExerciseIndex,
  historyFromResponse,
  type ExerciseIndex,
  type HistoryEntry,
} from "@/utils/exerciseHistory";
import type { Arm, Workout, WorkoutExercise } from "@/types/domain";

/**
 * Compare scope setting values
 * "intensity": compare against workouts logged with the same intensity tag
 * "all": compare against every workout
 */
export const COMPARE_SCOPES = ["intensity", "all"] as const;
export type CompareScope = (typeof COMPARE_SCOPES)[number];

type ArmArg = Arm | null | undefined;

const EMPTY_INDEX = buildExerciseIndex([]);

/**
 * Exercise history lookups for the workout editor.
 *
 * Only the history of the exercises in the workout is fetched, once per
 * exercise, and indexed when it arrives. The sets typed into the workout are
 * indexed once per edit, so a set's record star and % of max are table
 * lookups rather than scans of every workout.
 *
 * Records and % of max always use the full history, since a PR is a PR.
 * "Previous best" and "last time" honour the compare scope setting so a light
 * day is compared against previous light days.
 */
export function useExerciseHistory(workout: Ref<Workout>) {
  const compareScope = ref<CompareScope>("intensity");
  // Read only lookups, replaced whole when more history arrives
  const indexes = shallowRef<ReadonlyMap<string, ExerciseIndex>>(new Map());
  const requested = new Set<string>();
  let started = false;

  const names = computed(() => [
    ...new Set(workout.value.exercises.map((exercise) => exercise.name).filter(Boolean)),
  ]);

  /** Fetches the history of exercises not fetched yet */
  async function fetchMissing() {
    const missing = names.value.filter((name) => !requested.has(name));
    if (missing.length === 0) return;
    missing.forEach((name) => requested.add(name));
    try {
      const history = historyFromResponse(
        await getExerciseHistory(missing, workout.value.id ?? null),
      );
      const next = new Map(indexes.value);
      for (const [name, entries] of history) {
        next.set(name, buildExerciseIndex(entries, workout.value.id ?? null));
      }
      indexes.value = next;
    } catch (error) {
      missing.forEach((name) => requested.delete(name));
      console.error("Error loading exercise history:", error);
    }
  }

  /**
   * Loads the compare scope and the history of the workout's exercises, then
   * keeps up as exercises are added. Call it once the workout has loaded.
   */
  async function loadHistory() {
    started = true;
    try {
      compareScope.value = await getSetting<CompareScope>("compareScope", "intensity");
    } catch (error) {
      console.error("Error loading the compare scope:", error);
    }
    await fetchMissing();
  }

  watch(names, () => {
    if (started) fetchMissing();
  });

  function indexOf(exerciseName: string): ExerciseIndex {
    return indexes.value.get(exerciseName) ?? EMPTY_INDEX;
  }

  /** The unsaved sets of the current workout, indexed once per edit */
  const current = computed(() => {
    const byName = new Map<string, HistoryEntry[]>();
    for (const exercise of workout.value.exercises) {
      const entries = byName.get(exercise.name) ?? [];
      entries.push({
        workoutId: undefined,
        workoutName: "",
        date: new Date(),
        intensity: null,
        sets: exercise.sets || [],
      });
      byName.set(exercise.name, entries);
    }
    return new Map(
      [...byName].map(([name, entries]) => [name, buildExerciseIndex(entries)]),
    );
  });

  function currentOf(exerciseName: string): ExerciseIndex {
    return current.value.get(exerciseName) ?? EMPTY_INDEX;
  }

  /** The intensity comparisons narrow to, when the setting asks for it */
  function scopeIntensity(exercise: WorkoutExercise) {
    return compareScope.value === "intensity" ? exercise.intensity || null : null;
  }

  /**
   * Weight as a percentage of the all-time max (including this workout)
   */
  function getMaxPercentage(exerciseName: string, weight: number | null, arm: ArmArg): string {
    if (!weight || weight <= 0) return "-";
    const max = Math.max(
      indexOf(exerciseName).maxWeight(arm),
      currentOf(exerciseName).maxWeight(arm),
    );
    return max > 0 ? `${Math.round((weight / max) * 100)}%` : "-";
  }

  /**
   * Previous best reps at this weight, within the compare scope
   */
  function getPreviousReps(exercise: WorkoutExercise, weight: number | null, arm: ArmArg) {
    return indexOf(exercise.name).bestReps(weight, arm, scopeIntensity(exercise));
  }

  /**
   * Highest reps ever at this weight, including the current workout
   */
  function getHighestReps(exerciseName: string, weight: number | null, arm: ArmArg) {
    const historical = indexOf(exerciseName).bestReps(weight, arm);
    const now = currentOf(exerciseName).bestReps(weight, arm);
    const best = Math.max(historical || 0, now || 0);
    return best > 0 ? best : null;
  }

  /** True when this set beats every previous set at this weight (all history) */
  function isRepRecord(
    exerciseName: string,
    weight: number | null,
    reps: number | null,
    arm: ArmArg,
  ): boolean {
    if (!weight || !reps || weight <= 0 || reps <= 0) return false;
    const previous = indexOf(exerciseName).bestReps(weight, arm);
    if (previous !== null && reps <= previous) return false;
    // Only star the best set for this weight within the current workout
    return reps === currentOf(exerciseName).bestReps(weight, arm);
  }

  /** True when this weight is heavier than anything in history */
  function isWeightRecord(exerciseName: string, weight: number | null, arm: ArmArg): boolean {
    if (!weight || weight <= 0) return false;
    return weight > indexOf(exerciseName).maxWeight(arm);
  }

  /**
   * The most recent previous performance of this exercise within the compare scope
   */
  function getLastTime(exercise: WorkoutExercise): HistoryEntry | null {
    return indexOf(exercise.name).lastEntry(scopeIntensity(exercise));
  }

  return {
    compareScope,
    loadHistory,
    getMaxPercentage,
    getPreviousReps,
    getHighestReps,
    isRepRecord,
    isWeightRecord,
    getLastTime,
  };
}
