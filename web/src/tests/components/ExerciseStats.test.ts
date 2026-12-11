import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import ExerciseStats from "@/components/ExerciseStats.vue";
import { server } from "../helpers/msw";
import { backend } from "../mocks/backend";

// Counts the charts made, jsdom cannot draw them anyway
const charts = vi.hoisted(() => ({ made: 0, destroyed: 0 }));

vi.mock("chart.js", () => {
  class Chart {
    static register() {}
    constructor() {
      charts.made++;
    }
    destroy() {
      charts.destroyed++;
    }
    zoomScale() {}
  }
  return { Chart, registerables: [] };
});
vi.mock("chartjs-plugin-zoom", () => ({ default: {} }));
vi.mock("chartjs-adapter-date-fns", () => ({}));

describe("ExerciseStats.vue", () => {
  let requested: string[];
  const record = ({ request }: { request: Request }) => {
    const url = new URL(request.url);
    requested.push(decodeURIComponent(url.pathname + url.search).replaceAll("+", " "));
  };

  beforeEach(() => {
    charts.made = 0;
    charts.destroyed = 0;
    requested = [];
    server.events.on("request:start", record);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  });

  afterEach(() => {
    server.events.removeListener("request:start", record);
  });

  it("loads the exercise's history and makes its chart once", async () => {
    backend.seed({
      workouts: [
        {
          started: new Date("2026-01-05T17:00:00Z"),
          exercises: [
            { name: "Bench Press", intensity: "heavy", sets: [{ type: "warmup", weight: 60, reps: 10 }, { weight: 100, reps: 5 }] },
          ],
        },
        {
          started: new Date("2026-01-12T17:00:00Z"),
          exercises: [{ name: "Bench Press", intensity: "light", sets: [{ weight: 80, reps: 10 }] }],
        },
        {
          started: new Date("2026-01-13T17:00:00Z"),
          exercises: [{ name: "Deadlift", sets: [{ weight: 200, reps: 3 }] }],
        },
      ],
    });

    const wrapper = mount(ExerciseStats, {
      props: { exercise: { name: "Bench Press", type: "strength" }, isOpen: true },
    });
    await flushPromises();

    expect(requested.filter((path) => path !== "/api/settings")).toEqual([
      "/api/exercises/history?name=Bench Press",
    ]);
    expect(charts.made).toBe(1);
    // Two working sets, the warm up left out, and 100 the heaviest
    expect(wrapper.text()).toContain("2");
    expect(wrapper.text()).toContain("100kg");

    await wrapper.setProps({ isOpen: false });
    expect(charts.destroyed).toBe(1);
    wrapper.unmount();
  });
});
