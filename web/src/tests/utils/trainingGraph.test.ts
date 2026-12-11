import { describe, it, expect } from "vitest";
import { buildTrainingGraph, graphStart, setsLevel, weekStartDay } from "@/utils/trainingGraph";
import type { WorkoutSummary } from "@/types/domain";

// Friday Dec 11 2026, a week that starts on Monday Dec 7
const today = new Date(2026, 11, 11, 12);

const workout = (date: Date, sets = 10, intensity: "heavy" | "light" | null = null): WorkoutSummary =>
  ({
    id: crypto.randomUUID(),
    name: "W",
    started: date.toISOString(),
    ended: null,
    durationSeconds: null,
    exercises: [
      {
        name: "Bench Press",
        muscleGroup: "",
        type: "strength",
        displayType: "reps",
        singleArm: false,
        intensity,
        sets,
        volume: 0,
        totalSeconds: 0,
        totalDistance: 0,
        topSets: [],
      },
    ],
  }) as WorkoutSummary;

/** Workouts on the given weekdays of the weeks before this one */
function history(weeks: number, days = [0, 2]): WorkoutSummary[] {
  const out: WorkoutSummary[] = [];
  for (let w = 1; w <= weeks; w++) {
    for (const d of days) out.push(workout(new Date(2026, 11, 7 - w * 7 + d, 17)));
  }
  return out;
}

describe("buildTrainingGraph", () => {
  it("lays out 17 weeks from Monday to Sunday ending this week", () => {
    const graph = buildTrainingGraph([], today);
    expect(graph.weeks).toHaveLength(17);
    expect(graphStart(today)).toEqual(new Date(2026, 7, 17));
    expect(graph.thisWeek.days.map((d) => d.key)).toEqual([
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
    ]);
    expect(graph.thisWeek.days[4]!.today).toBe(true);
    expect(graph.thisWeek.days[5]!.future).toBe(true);
  });

  it("sums each day's sets and intensity and counts workouts a week", () => {
    const graph = buildTrainingGraph(
      [workout(new Date(2026, 11, 7, 17), 18, "heavy"), workout(new Date(2026, 11, 7, 19), 4, "light"), ...history(14)],
      today,
    );
    const monday = graph.thisWeek.days[0]!;
    expect([monday.workouts.length, monday.sets, monday.intensity]).toEqual([2, 22, "heavy"]);
    // 12 bars, oldest first, this week last
    expect(graph.bars).toHaveLength(12);
    expect(graph.bars.at(-1)).toBe(graph.thisWeek);
    expect(graph.bars.map((week) => week.workouts)).toEqual([2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2]);
    expect(graph.total).toBe(30);
  });

  it("starts the week on Sunday when the user says so", () => {
    const graph = buildTrainingGraph([], today, { weekStart: weekStartDay("sunday") });
    expect(graph.thisWeek.days.map((d) => d.key)).toEqual([
      "2026-12-06",
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
    ]);
    expect(graph.thisWeek.days[0]!.weekday).toBe(6);
    // The 4 month graph's rows start on the same day
    expect(graph.weeks[0]!.days[0]!.weekday).toBe(6);
    expect([weekStartDay("monday"), weekStartDay(undefined), weekStartDay("sunday")]).toEqual([0, 0, 6]);
  });

  it("colors by sets in four steps", () => {
    expect([0, 5, 12, 13, 18, 30].map((sets) => setsLevel(sets, sets > 0))).toEqual([0, 1, 1, 2, 3, 4]);
  });
});
