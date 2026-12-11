import { describe, it, expect } from "vitest";
import { getWorkout, saveWorkout, saveWorkoutTemplate } from "@/api/data";
import { backend } from "../mocks/backend";
import type { WorkoutExercise, WorkoutSet } from "@/types/domain";

const set = (fields: Partial<WorkoutSet>): WorkoutSet => ({
  type: "regular",
  weight: 20,
  distance: null,
  reps: 8,
  time: "",
  rpe: null,
  arm: "",
  notes: "",
  ...fields,
});

const curl = (sets: WorkoutSet[]): WorkoutExercise => ({
  name: "Hammer Curl",
  muscleGroup: "Biceps",
  type: "strength",
  displayType: "reps",
  singleArm: false,
  intensity: null,
  sets,
});

describe("sets in request bodies", () => {
  it("sends every set type and the done state", async () => {
    const saved = await saveWorkout({
      name: "Arms",
      started: new Date("2026-12-11T17:00:00Z"),
      ended: null,
      notes: "",
      exercises: [
        curl([
          set({ type: "warmup", done: true }),
          set({ type: "failure", rpe: 10, done: true }),
          set({ type: "drop" }),
        ]),
      ],
    } as never);
    const again = await getWorkout(saved.id!);
    expect(again!.exercises[0]!.sets.map((s) => [s.type, s.done ?? false])).toEqual([
      ["warmup", true],
      ["failure", true],
      ["drop", false],
    ]);
  });

  it("leaves done out of a template", async () => {
    await saveWorkoutTemplate({ name: "Arms", notes: "", exercises: [curl([set({ done: true })])] } as never);
    expect(backend.templates[0]!.exercises[0]!.sets[0]).not.toHaveProperty("done");
  });
});
