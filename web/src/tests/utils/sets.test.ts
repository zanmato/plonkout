import { describe, it, expect } from "vitest";
import {
  findWarmup,
  isLogged,
  foldedWarmups,
  formatDuration,
  parseDuration,
  warmupInsertIndex,
  warmupSteps,
  weightIncrement,
} from "@/utils/sets";
import type { WorkoutSet } from "@/types/domain";

const set = (fields: Partial<WorkoutSet>): WorkoutSet => ({
  type: "regular",
  weight: null,
  distance: null,
  reps: null,
  time: "",
  rpe: null,
  arm: "",
  notes: "",
  ...fields,
});

describe("set durations", () => {
  it("reads seconds, m:ss and h:mm:ss", () => {
    expect(parseDuration("45")).toBe(45);
    expect(parseDuration("0:20")).toBe(20);
    expect(parseDuration("1:02:03")).toBe(3723);
    expect(parseDuration("")).toBeNull();
    expect(parseDuration("abc")).toBeNull();
  });

  it("writes m:ss, and h:mm:ss from an hour", () => {
    expect(formatDuration(22)).toBe("0:22");
    expect(formatDuration(125)).toBe("2:05");
    expect(formatDuration(3723)).toBe("1:02:03");
  });
});

describe("warm up ramp", () => {
  it("follows the ramp and rounds to the exercise's increment", () => {
    // Five steps to 34 kg dumbbells, loaded by 2 kg
    expect(warmupSteps(34, 5, 2).map((s) => [s.weight, s.reps])).toEqual([
      [12, 10],
      [18, 6],
      [22, 4],
      [28, 2],
      [30, 1],
    ]);
    // Three steps to a 100 kg bar
    expect(warmupSteps(100, 3, 2.5).map((s) => [Math.round(s.share * 100), s.weight, s.reps])).toEqual([
      [50, 50, 8],
      [70, 70, 4],
      [85, 85, 2],
    ]);
    // Never as heavy as the working set, 0.92 of 25 would round to it
    expect(warmupSteps(25, 6, 2.5).at(-1)!.weight).toBe(22.5);
    // Six steps, never below one increment
    const six = warmupSteps(4, 6, 1);
    expect(six).toHaveLength(6);
    expect(six[0]!.weight).toBe(1);
  });

  it("finds the increment from the logged weights", () => {
    expect(weightIncrement([22, 16, 34], "kg", 34)).toBe(2);
    expect(weightIncrement([100, 145, 130], "kg", 145)).toBe(2.5);
    expect(weightIncrement([21.25, 20, 18.75], "kg", 21.25)).toBe(1.25);
    // Too little history to tell
    expect(weightIncrement([22], "kg", 22)).toBe(1);
    expect(weightIncrement([], "kg", 100)).toBe(2.5);
    expect(weightIncrement([], "lbs", 225)).toBe(5);
  });

  it("puts a warm up before the working sets, lighter ones first", () => {
    const sets = [set({ type: "warmup", weight: 10, reps: 10 }), set({ weight: 34, reps: 3 })];
    expect(warmupInsertIndex(sets, 20)).toBe(1);
    expect(warmupInsertIndex(sets, 5)).toBe(0);
    expect(warmupInsertIndex([set({ weight: 34 })], 20)).toBe(0);
    expect(findWarmup(sets, { weight: 10, reps: 10 })).toBe(0);
    expect(findWarmup(sets, { weight: 34, reps: 3 })).toBe(-1);
    // Per arm, a warm up goes among its own arm's, after the other arm's
    const arms = [set({ type: "warmup", weight: 10, arm: "left" }), set({ type: "warmup", weight: 20, arm: "left" }), set({ weight: 34 })];
    expect(warmupInsertIndex(arms, 15, "left")).toBe(1);
    expect(warmupInsertIndex(arms, 30, "right")).toBe(2);
    expect(findWarmup(arms, { weight: 10, reps: 10, arm: "right" })).toBe(-1);
  });

  it("counts a set as logged when done or filled in, a target's set only when done", () => {
    expect(isLogged(set({}), "reps")).toBe(false);
    expect(isLogged(set({ weight: 20 }), "reps")).toBe(false);
    expect(isLogged(set({ weight: 20, reps: 0 }), "reps")).toBe(false);
    expect(isLogged(set({ weight: 20, reps: 8 }), "reps")).toBe(true);
    expect(isLogged(set({ weight: 0, reps: 8 }), "reps")).toBe(true);
    expect(isLogged(set({ done: true }), "reps")).toBe(true);
    // A hold is logged by its time
    expect(isLogged(set({ time: "0:30" }), "time")).toBe(true);
    expect(isLogged(set({ weight: 20, reps: 8 }), "time")).toBe(false);
    // A set with a target waits for As planned or its tick
    expect(isLogged(set({ weight: 20, reps: 8, targetId: "t1", targetSeq: 1 }), "reps")).toBe(false);
    expect(isLogged(set({ targetId: "t1", targetSeq: 1, done: true }), "reps")).toBe(true);
  });

  it("folds warm ups once filled in, but not the one being typed in", () => {
    const sets = [set({ type: "warmup", weight: 10, reps: 10 }), set({ type: "warmup", weight: 15 }), set({ weight: 34, reps: 3 })];
    expect(foldedWarmups(sets)).toEqual([0]);
    expect(foldedWarmups(sets, "reps", 0)).toEqual([]);
  });

  it("folds only the done warm ups at the start", () => {
    const sets = [
      set({ type: "warmup", done: true }),
      set({ type: "warmup" }),
      set({ type: "warmup", done: true }),
      set({ done: true }),
      set({ type: "warmup", done: true }),
    ];
    expect(foldedWarmups(sets)).toEqual([0, 2]);
  });
});
