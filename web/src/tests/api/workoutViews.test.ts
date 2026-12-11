import { describe, it, expect, vi } from "vitest";
import {
  getAllWorkoutSummaries,
  getExerciseHistory,
  getRecords,
  getWorkoutSummaries,
} from "@/api/data";
import { backend, type SetSeed } from "../mocks/backend";

// The same cases as the server's tests, so the fake keeps to its contract

const set = (weight: number, reps: number, arm: SetSeed["arm"] = ""): SetSeed => ({ weight, reps, arm });
const rows = (records: { reps: number; arm: string; weight: number; date: string }[]) =>
  records.map((r) => [r.reps, r.arm, r.weight, new Date(r.date).getUTCFullYear()]);
const day = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d, 17));

describe("workout summaries", () => {
  const seed = () =>
    backend.seed({
      workouts: [
        {
          name: "A",
          started: day(2026, 9, 1),
          ended: new Date(day(2026, 9, 1).getTime() + 40 * 60_000),
          exercises: [
            { name: "Bench Press", intensity: "heavy", sets: [{ type: "warmup", weight: 60, reps: 10 }, set(100, 5), set(90, 8)] },
            { name: "Pronation Curl", singleArm: true, sets: [set(25, 5, "right"), set(21, 5, "left")] },
            { name: "Plank", displayType: "time", sets: [{ time: "0:45" }, { time: "1:10" }] },
          ],
        },
        {
          name: "B",
          started: day(2026, 9, 8),
          exercises: [
            { name: "Bench Press", sets: [set(100, 5), set(95, 8)] },
            { name: "Pronation Curl", singleArm: true, sets: [set(27.5, 3, "right"), set(20, 5, "left")] },
          ],
        },
        {
          name: "C",
          started: day(2026, 9, 15),
          exercises: [{ name: "Bench Press", sets: [set(102.5, 3), {}] }],
        },
      ],
    });

  it("pages newest first with top sets and records", async () => {
    seed();
    const first = await getWorkoutSummaries({ limit: 2 });
    expect(first.workouts.map((w) => w.name)).toEqual(["C", "B"]);
    expect(first.next).toBeTruthy();

    const c = first.workouts[0]!.exercises[0]!;
    expect(c.sets).toBe(1);
    expect(c.topSets).toEqual([{ arm: "", weight: 102.5, reps: 3, time: "", distance: null, record: true }]);

    const b = first.workouts[1]!;
    expect(b.durationSeconds).toBeNull();
    expect(b.exercises[0]!.topSets[0]!.record).toBe(false);
    expect(b.exercises[1]!.topSets.map((t) => [t.arm, t.weight, t.record])).toEqual([
      ["left", 20, false],
      ["right", 27.5, true],
    ]);

    const second = await getWorkoutSummaries({ limit: 2, cursor: first.next });
    expect(second.next).toBeUndefined();
    const a = second.workouts[0]!;
    expect(a.durationSeconds).toBe(2400);
    expect(a.exercises[0]).toMatchObject({ sets: 2, volume: 1220 });
    expect(a.exercises[2]!.topSets[0]).toMatchObject({ time: "1:10", record: false });

    expect((await getAllWorkoutSummaries()).map((w) => w.name)).toEqual(["C", "B", "A"]);
  });
});

describe("records and history", () => {
  const seed = () => {
    const lift = (started: Date, name: string, sets: SetSeed[]) => ({
      name: "Pass",
      started,
      exercises: [{ name, intensity: "heavy" as const, sets }],
    });
    return backend.seed({
      workouts: [
        lift(day(2025, 1, 10), "Bench Press", [set(100, 5), set(110, 1)]),
        lift(day(2025, 2, 10), "Pronation Curl", [set(25, 5, "right"), set(21, 5, "left")]),
        lift(day(2026, 3, 10), "Bench Press", [{ type: "warmup", weight: 200, reps: 1 }, set(105, 5)]),
        lift(day(2026, 4, 10), "Pronation Curl", [set(27.5, 5, "right")]),
        lift(day(2026, 6, 10), "Bench Press", [set(102.5, 3)]),
        lift(day(2026, 7, 10), "Bench Press", [set(112.5, 2)]),
      ],
    });
  };


  it("keeps the standing rep maxes per arm", async () => {
    seed();
    const all = await getRecords();
    expect(all.years).toEqual([2026, 2025]);
    expect(all.exercises.map((e) => e.name)).toEqual(["Bench Press", "Pronation Curl"]);
    expect(rows(all.exercises[0]!.records)).toEqual([
      [2, "", 112.5, 2026],
      [5, "", 105, 2026],
    ]);
    expect(all.exercises[1]!.singleArm).toBe(true);
    expect(rows(all.exercises[1]!.records)).toEqual([
      [5, "left", 21, 2025],
      [5, "right", 27.5, 2026],
    ]);

    const y2025 = await getRecords(2025);
    expect(y2025.exercises.map((e) => e.name)).toEqual(["Pronation Curl"]);
    expect(rows(y2025.exercises[0]!.records)).toHaveLength(2);
  });

  it("answers the history per name asked, newest first", async () => {
    const last = seed().workouts.at(-1)!.id;
    const [bench, curl, nothing] = await getExerciseHistory(
      ["Bench Press", "pronation curl", "Nothing"],
      last,
    );
    expect(bench!.entries.map((e) => new Date(e.started).getUTCFullYear())).toEqual([2026, 2026, 2025]);
    expect(bench!.entries[1]!.sets[0]!.type).toBe("warmup");
    expect(curl!.name).toBe("pronation curl");
    expect(curl!.entries).toHaveLength(2);
    expect(nothing!.entries).toEqual([]);
  });
});

describe("record rules", () => {
  it("counts sets of both arms for either arm and never stars a first time", async () => {
    backend.seed({
      workouts: [
        { started: day(2026, 1, 5), exercises: [{ name: "Side Pressure", singleArm: true, sets: [set(30, 5, "both")] }] },
        { started: day(2026, 1, 12), exercises: [{ name: "Side Pressure", singleArm: true, sets: [set(28, 5, "right")] }] },
        { started: day(2026, 1, 19), exercises: [{ name: "Side Pressure", singleArm: true, sets: [set(31, 5, "right"), set(26, 5, "left")] }] },
      ],
    });
    const [third, second, first] = (await getWorkoutSummaries()).workouts.map((w) => w.exercises[0]!.topSets);
    expect(first!.map((t) => t.record)).toEqual([false]);
    expect(second!.map((t) => [t.arm, t.record])).toEqual([["right", false]]);
    expect(third!.map((t) => [t.arm, t.record])).toEqual([
      ["left", false],
      ["right", true],
    ]);

    const side = (await getRecords()).exercises[0]!;
    expect(side.singleArm).toBe(true);
    expect(rows(side.records)).toEqual([
      [5, "left", 30, 2026],
      [5, "right", 31, 2026],
    ]);

    const plain = await getWorkoutSummaries({ records: false });
    expect(plain.workouts[0]!.exercises[0]!.topSets.some((t) => t.record)).toBe(false);
  });

  it("keeps drop sets out of the records, like the server", async () => {
    backend.seed({
      workouts: [
        {
          started: day(2026, 1, 5),
          exercises: [
            {
              name: "Bench Press",
              sets: [
                { weight: 100, reps: 5 },
                { weight: 100, reps: 6, type: "failure" },
                { weight: 120, reps: 8, type: "drop" },
              ],
            },
          ],
        },
      ],
    });
    expect(rows((await getRecords()).exercises[0]!.records)).toEqual([[6, "", 100, 2026]]);
  });

  it("adds up times and distances", async () => {
    backend.seed({
      workouts: [
        {
          started: day(2026, 1, 5),
          exercises: [
            {
              name: "Running",
              type: "cardio",
              displayType: "time",
              sets: [{ type: "warmup", time: "5:00", distance: 0.8 }, { time: "30:00", distance: 5 }, { time: "15m", distance: 2.5 }],
            },
          ],
        },
      ],
    });
    const run = (await getWorkoutSummaries()).workouts[0]!.exercises[0]!;
    expect(run).toMatchObject({ sets: 2, totalSeconds: 2700, totalDistance: 7.5 });
  });
});

describe("record years", () => {
  it("counts years in the device's time zone", async () => {
    backend.seed({
      workouts: [
        { started: new Date(Date.UTC(2025, 11, 31, 23, 30)), exercises: [{ name: "Bench Press", sets: [set(100, 5)] }] },
      ],
    });
    const zone = vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({
      ...new Intl.DateTimeFormat().resolvedOptions(),
      timeZone: "Europe/Stockholm",
    });
    try {
      expect((await getRecords()).years).toEqual([2026]);
      expect((await getRecords(2026)).exercises).toHaveLength(1);
    } finally {
      zone.mockRestore();
    }
  });
});
