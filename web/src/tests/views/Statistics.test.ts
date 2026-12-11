import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import Statistics from "@/views/Statistics.vue";
import { server } from "../helpers/msw";
import { backend } from "../mocks/backend";

// Keeps what each chart was made with
const configs = vi.hoisted(() => [] as { type: string; data: { labels: string[]; datasets: { data: number[] }[] } }[]);

vi.mock("chart.js", () => {
  class Chart {
    static register() {}
    constructor(_canvas: unknown, config: (typeof configs)[number]) {
      configs.push(config);
    }
    destroy() {}
  }
  return { Chart, registerables: [] };
});
vi.mock("chartjs-adapter-date-fns", () => ({}));

describe("Statistics.vue", () => {
  let wrapper: VueWrapper<any>;
  let requested: string[];
  const record = ({ request }: { request: Request }) => {
    requested.push(new URL(request.url).pathname + new URL(request.url).search);
  };

  beforeEach(() => {
    requested = [];
    configs.length = 0;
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
    // Statistics shows no stars, so it asks for no record flags
    expect(requested.filter((path) => path.startsWith("/api/workouts"))).toEqual([
      "/api/workouts/summaries?limit=500&records=false",
    ]);
  });

  it("charts the durations of the 10 newest workouts, oldest first", async () => {
    backend.seed({
      workouts: Array.from({ length: 12 }, (_, i) => ({
        started: new Date(Date.UTC(2026, 0, 1 + i, 17)),
        // Workout i lasts i + 1 minutes
        ended: new Date(Date.UTC(2026, 0, 1 + i, 17, i + 1)),
      })),
    });
    wrapper = mount(Statistics);
    await flushPromises();

    const durations = configs.findLast((c) => c.type === "line")!.data.datasets[0]!.data;
    expect(durations).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });
});
