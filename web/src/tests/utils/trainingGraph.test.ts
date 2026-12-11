import { describe, it, expect } from "vitest";
import {
  buildTrainingGraph,
  graphStart,
  planSessionsPerWeek,
  setsLevel,
  usualPerWeek,
  type GraphWeek,
} from "@/utils/trainingGraph";
import type { Plan, WorkoutSummary } from "@/types/domain";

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

/** Workouts on Mondays and Wednesdays of the weeks before this one, most recent first */
function history(weeks: number, days = [0, 2]): WorkoutSummary[] {
  const out: WorkoutSummary[] = [];
  for (let w = 1; w <= weeks; w++) {
    for (const d of days) out.push(workout(new Date(2026, 11, 7 - w * 7 + d, 17)));
  }
  return out;
}

describe("buildTrainingGraph", () => {
  it("lays out 17 weeks from Monday to Sunday ending this week", () => {
    const graph = buildTrainingGraph([], today, null);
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

  it("goes by the usual week without a plan, and plans the days usually trained", () => {
    // Two a week for 10 weeks, Monday and Wednesday, and this Monday done
    const graph = buildTrainingGraph(
      [workout(new Date(2026, 11, 7, 17), 18, "heavy"), ...history(10)],
      today,
      null,
    );
    expect(graph.goal).toBe(2);
    expect(graph.goalSource).toBe("usual");
    const monday = graph.thisWeek.days[0]!;
    expect([monday.sets, monday.intensity]).toEqual([18, "heavy"]);
    // One session left: Wednesday is past, so the first day from today on
    expect(graph.thisWeek.days.filter((d) => d.planned).map((d) => d.key)).toEqual(["2026-12-11"]);
    // 10 weeks met before this one, this one half way
    expect(graph.pills).toEqual([0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.5]);
    expect(graph.streak).toBe(10);
    expect(graph.total).toBe(21);
  });

  it("goes by the plan's sessions a week when there is one", () => {
    const graph = buildTrainingGraph(history(4), today, 3);
    expect(graph.goal).toBe(3);
    expect(graph.goalSource).toBe("plan");
    expect(graph.streak).toBe(0);
    expect(graph.pills.slice(-6)).toEqual([0, 2 / 3, 2 / 3, 2 / 3, 2 / 3, 0]);
    // Three left this week, Friday to Sunday
    expect(graph.thisWeek.days.filter((d) => d.planned)).toHaveLength(3);
  });

  it("counts this week in the streak once it is met", () => {
    const thisWeek = [workout(new Date(2026, 11, 7, 17)), workout(new Date(2026, 11, 9, 17))];
    const graph = buildTrainingGraph([...thisWeek, ...history(3)], today, 2);
    expect(graph.streak).toBe(4);
    expect(graph.thisWeek.days.some((d) => d.planned)).toBe(false);
  });
});

describe("weekly goal", () => {
  it("takes the plan's sessions that share the next session's week", () => {
    const session = (week: number | null) => ({ week }) as Plan["sessions"][number];
    const plan = { sessions: [session(1), session(1), session(2), session(2), session(2)] } as Plan;
    expect(planSessionsPerWeek(plan, 1)).toBe(2);
    expect(planSessionsPerWeek(plan, 2)).toBe(3);
    expect(planSessionsPerWeek(plan, null)).toBe(3);
    expect(planSessionsPerWeek({ sessions: [session(null)] } as Plan, null)).toBeNull();
    expect(planSessionsPerWeek(null, 1)).toBeNull();
  });

  it("is the median of the weeks trained, this week left out", () => {
    const weeks = [1, 3, 0, 2, 3, 9].map((workouts) => ({ workouts }) as GraphWeek);
    expect(usualPerWeek(weeks)).toBe(3);
    expect(usualPerWeek([{ workouts: 0 } as GraphWeek])).toBe(1);
  });

  it("colors by sets in four steps", () => {
    expect([0, 5, 12, 13, 18, 30].map((sets) => setsLevel(sets, sets > 0))).toEqual([0, 1, 1, 2, 3, 4]);
  });
});
