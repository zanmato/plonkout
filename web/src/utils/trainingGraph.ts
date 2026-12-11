/**
 * The Log tab's training graph: this week, workouts a week over the last 12
 * weeks, and the last 4 months day by day. Pure, so it is tested
 * without a clock or a server.
 */
import type { Intensity, WorkoutSummary } from "@/types/domain";

/** Weeks shown on the 4 month page, this one included */
export const GRAPH_WEEKS = 17;
/** Weeks of bars under this week, this one included */
export const BAR_WEEKS = 12;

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
}

export interface GraphWeek {
  /** The week's first day, a Monday or the locale's first day */
  start: Date;
  days: GraphDay[];
  workouts: number;
}

export interface GraphOptions {
  /** The first day of the week, Monday 0 to Sunday 6 */
  weekStart?: number;
}

export interface TrainingGraph {
  weeks: GraphWeek[];
  thisWeek: GraphWeek;
  /** Workouts in each of the last 12 weeks, oldest first */
  bars: GraphWeek[];
  /** Workouts over the 17 weeks */
  total: number;
}

export function dayKey(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${m}-${d}`;
}

/** The weekday of a date, Monday 0 to Sunday 6 */
export function weekdayOf(date: Date): number {
  return (date.getDay() + 6) % 7;
}

/** The first day of the week a date is in, at midnight */
export function weekStartOf(date: Date, weekStart = 0): Date {
  const first = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  first.setDate(first.getDate() - ((weekdayOf(first) - weekStart + 7) % 7));
  return first;
}

/**
 * The first day of the week, Monday 0 to Sunday 6: Monday in Swedish, else
 * the locale's own where the browser knows it, else Monday.
 */
export function localeWeekStart(locale: string, browserLocale = typeof navigator === "undefined" ? "" : navigator.language): number {
  if (locale.startsWith("sv")) return 0;
  // The app's "en" says nothing of the region, the browser's en-GB or en-US does
  const tag = browserLocale.startsWith(locale) ? browserLocale : locale;
  try {
    const info = new Intl.Locale(tag) as Intl.Locale & {
      getWeekInfo?: () => { firstDay: number };
      weekInfo?: { firstDay: number };
    };
    const firstDay = info.getWeekInfo?.().firstDay ?? info.weekInfo?.firstDay;
    if (firstDay) return (firstDay + 6) % 7;
  } catch {
    // An unknown tag starts on Monday
  }
  return 0;
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

/** The first day the graph shows, 16 weeks before this week's first day */
export function graphStart(today: Date, weekStart = 0): Date {
  return addDays(weekStartOf(today, weekStart), -(GRAPH_WEEKS - 1) * 7);
}

function dayIntensity(workouts: WorkoutSummary[]): Intensity | null {
  const all = workouts.flatMap((workout) => workout.exercises.map((exercise) => exercise.intensity));
  if (all.includes("heavy")) return "heavy";
  if (all.includes("light")) return "light";
  return null;
}

/** Builds the graph from the workouts of the last 17 weeks. */
export function buildTrainingGraph(workouts: WorkoutSummary[], today: Date, options: GraphOptions = {}): TrainingGraph {
  const weekStart = options.weekStart ?? 0;
  const byDay = new Map<string, WorkoutSummary[]>();
  for (const workout of workouts) {
    const key = dayKey(new Date(workout.started));
    byDay.set(key, [...(byDay.get(key) ?? []), workout]);
  }

  const todayKey = dayKey(today);
  const first = graphStart(today, weekStart);
  const weeks: GraphWeek[] = [];
  let total = 0;
  for (let w = 0; w < GRAPH_WEEKS; w++) {
    const start = addDays(first, w * 7);
    const days: GraphDay[] = [];
    let count = 0;
    for (let d = 0; d < 7; d++) {
      const date = addDays(start, d);
      const key = dayKey(date);
      const dayWorkouts = byDay.get(key) ?? [];
      count += dayWorkouts.length;
      days.push({
        key,
        date,
        weekday: weekdayOf(date),
        workouts: dayWorkouts,
        sets: dayWorkouts.reduce((sum, workout) => sum + workout.exercises.reduce((s, e) => s + e.sets, 0), 0),
        intensity: dayIntensity(dayWorkouts),
        future: key > todayKey,
        today: key === todayKey,
      });
    }
    total += count;
    weeks.push({ start, days, workouts: count });
  }

  return { weeks, thisWeek: weeks.at(-1)!, bars: weeks.slice(-BAR_WEEKS), total };
}

/** Color level 0 to 4 of a day by its working sets, 0 for no training */
export function setsLevel(sets: number, trained: boolean): number {
  if (!trained) return 0;
  return Math.min(4, Math.max(1, 1 + Math.floor((sets - 8) / 5)));
}
