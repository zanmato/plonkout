import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import Statistics from "@/views/Statistics.vue";
import { server } from "../helpers/msw";
import { backend } from "../mocks/backend";

vi.mock("chart.js", () => {
  class Chart {
    static register() {}
    destroy() {}
  }
  return { Chart, registerables: [] };
});
vi.mock("chartjs-adapter-date-fns", () => ({}));

describe("Statistics.vue", () => {
  let wrapper: VueWrapper<any>;
  let requested: string[];
  const record = ({ request }: { request: Request }) => {
    requested.push(new URL(request.url).pathname);
  };

  beforeEach(() => {
    requested = [];
    server.events.on("request:start", record);
  });

  afterEach(() => {
    server.events.removeListener("request:start", record);
    wrapper?.unmount();
  });

  it("sums up the workouts from their summaries", async () => {
    backend.seed({
      workouts: [
        {
          started: new Date("2026-01-05T17:00:00Z"),
          ended: new Date("2026-01-05T18:00:00Z"),
          exercises: [
            { name: "Bench Press", muscleGroup: "Chest", sets: [{ type: "warmup", weight: 60, reps: 10 }, { weight: 100, reps: 5 }] },
            { name: "Wrist Curl", muscleGroup: "Forearm", sets: [{ weight: 20, reps: 10 }, { weight: 20, reps: 10 }] },
          ],
        },
        {
          started: new Date("2026-01-12T17:00:00Z"),
          ended: new Date("2026-01-12T17:30:00Z"),
          exercises: [{ name: "Bench Press", muscleGroup: "Chest", sets: [{ weight: 100, reps: 6 }] }],
        },
      ],
    });
    wrapper = mount(Statistics);
    await flushPromises();

    expect(wrapper.vm.totalWorkouts).toBe(2);
    expect(wrapper.vm.totalSets).toBe(4);
    expect(wrapper.vm.uniqueExercises).toBe(2);
    expect(wrapper.vm.averageWorkoutTime).toBe("45m");
    expect(wrapper.vm.topExercises[0]).toEqual({ name: "Bench Press", muscleGroup: "Chest", count: 2 });
    expect(requested).toContain("/api/workouts/summaries");
    expect(requested).not.toContain("/api/workouts");
  });
});
