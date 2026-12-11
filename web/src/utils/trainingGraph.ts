/**
 * The Log tab's training graph: this week, the last 12 weeks against the
 * weekly goal, and the last 4 months day by day. Pure, so it is tested
 * without a clock or a server.
 */
import type { Intensity, Plan, WorkoutSummary } from "@/types/domain";

/** Weeks shown on the 4 month page, this one included */
export const GRAPH_WEEKS = 17;
/** Weeks of pills under this week, this one included */
export const PILL_WEEKS = 12;

export interface GraphDay {
  /** Local calendar date as YYYY-MM-DD */
  key: string;
  date: Date;
  /** Monday is 0 */
  weekday: number;
  workouts: WorkoutSummary[];
  /** Working sets logged that day */
  sets: number;
  /** Heavy when any exercise was heavy, else light when any was light */
  intensity: Intensity | null;
  future: boolean;
  today: boolean;
  /** Not trained yet, but a session of this week's goal is expected */
  planned: boolean;
}

export interface GraphWeek {
  monday: Date;
  days: GraphDay[];
  workouts: number;
}

export interface TrainingGraph {
  weeks: GraphWeek[];
  thisWeek: GraphWeek;
  /** Workouts a week to call it met */
  goal: number;
  goalSource: "plan" | "usual";
  /** The last 12 weeks, oldest first, 0 to 1 for how much of the goal was met */
  pills: number[];
  /** Weeks met in a row, up to last week, plus this one once it is met */
  streak: number;
  /** Workouts over the 17 weeks */
  total: number;
}

export function dayKey(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${m}-${d}`;
}

export function mondayOf(date: Date): Date {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return monday;
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

/** The first day the graph shows, the Monday 16 weeks before this week's */
export function graphStart(today: Date): Date {
  return addDays(mondayOf(today), -(GRAPH_WEEKS - 1) * 7);
}

/**
 * Sessions a week in the active plan: the sessions that share the week
 * number of the next one. Null when the plan does not number its weeks.
 */
export function planSessionsPerWeek(plan: Plan | null | undefined, nextSessionWeek: number | null | undefined): number | null {
  if (!plan) return null;
  const numbered = plan.sessions.filter((session) => session.week !== null);
  if (numbered.length === 0) return null;
  const week = nextSessionWeek ?? numbered.at(-1)!.week;
  const count = numbered.filter((session) => session.week === week).length;
  return count > 0 ? count : null;
}

/**
 * The usual workouts a week: the median of the weeks trained at all among
 * the complete weeks shown, never less than one.
 */
export function usualPerWeek(weeks: GraphWeek[]): number {
  const counts = weeks
    .slice(0, -1)
    .map((week) => week.workouts)
    .filter((count) => count > 0)
    .sort((a, b) => a - b);
  if (counts.length === 0) return 1;
  const mid = Math.floor(counts.length / 2);
  const median = counts.length % 2 ? counts[mid]! : (counts[mid - 1]! + counts[mid]!) / 2;
  return Math.max(1, Math.round(median));
}

function dayIntensity(workouts: WorkoutSummary[]): Intensity | null {
  const all = workouts.flatMap((workout) => workout.exercises.map((exercise) => exercise.intensity));
  if (all.includes("heavy")) return "heavy";
  if (all.includes("light")) return "light";
  return null;
}

/**
 * Builds the graph from the workouts of the last 17 weeks.
 * @param planGoal - Sessions a week in the active plan, null without one
 */
export function buildTrainingGraph(workouts: WorkoutSummary[], today: Date, planGoal: number | null): TrainingGraph {
  const byDay = new Map<string, WorkoutSummary[]>();
  for (const workout of workouts) {
    const key = dayKey(new Date(workout.started));
    byDay.set(key, [...(byDay.get(key) ?? []), workout]);
  }

  const todayKey = dayKey(today);
  const start = graphStart(today);
  const weeks: GraphWeek[] = [];
  let total = 0;
  for (let w = 0; w < GRAPH_WEEKS; w++) {
    const monday = addDays(start, w * 7);
    const days: GraphDay[] = [];
    let count = 0;
    for (let d = 0; d < 7; d++) {
      const date = addDays(monday, d);
      const key = dayKey(date);
      const dayWorkouts = byDay.get(key) ?? [];
      count += dayWorkouts.length;
      days.push({
        key,
        date,
        weekday: d,
        workouts: dayWorkouts,
        sets: dayWorkouts.reduce((sum, workout) => sum + workout.exercises.reduce((s, e) => s + e.sets, 0), 0),
        intensity: dayIntensity(dayWorkouts),
        future: key > todayKey,
        today: key === todayKey,
        planned: false,
      });
    }
    total += count;
    weeks.push({ monday, days, workouts: count });
  }

  const goal = planGoal ?? usualPerWeek(weeks);
  const thisWeek = weeks.at(-1)!;

  // The sessions left this week go on the days from today on that are
  // trained most often, earlier first on a tie
  const left = Math.max(0, goal - thisWeek.workouts);
  const usage = [0, 0, 0, 0, 0, 0, 0];
  for (const week of weeks.slice(0, -1)) {
    for (const day of week.days) if (day.workouts.length > 0) usage[day.weekday]!++;
  }
  thisWeek.days
    .filter((day) => day.key >= todayKey && day.workouts.length === 0)
    .sort((a, b) => usage[b.weekday]! - usage[a.weekday]! || a.weekday - b.weekday)
    .slice(0, left)
    .forEach((day) => {
      day.planned = true;
    });

  const met = (week: GraphWeek) => Math.min(1, week.workouts / goal);
  const pills = weeks.slice(-PILL_WEEKS).map(met);

  let streak = 0;
  for (let i = weeks.length - 2; i >= 0 && met(weeks[i]!) >= 1; i--) streak++;
  if (met(thisWeek) >= 1) streak++;

  return { weeks, thisWeek, goal, goalSource: planGoal === null ? "usual" : "plan", pills, streak, total };
}

/** Color level 0 to 4 of a day by its working sets, 0 for no training */
export function setsLevel(sets: number, trained: boolean): number {
  if (!trained) return 0;
  return Math.min(4, Math.max(1, 1 + Math.floor((sets - 8) / 5)));
}
