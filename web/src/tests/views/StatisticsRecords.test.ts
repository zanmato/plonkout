import { describe, it, expect, afterEach, vi, type Mock } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import Statistics from "@/views/Statistics.vue";
import { backend } from "../mocks/backend";
import * as vueRouter from "vue-router";

vi.mock("chart.js", () => {
  class Chart {
    static register() {}
    destroy() {}
  }
  return { Chart, registerables: [] };
});
vi.mock("chartjs-adapter-date-fns", () => ({}));
// A router whose address changes, so Back can be tried
vi.mock("vue-router", async () => {
  const { reactive } = await import("vue");
  const route = reactive({ params: {}, query: {} as Record<string, string>, path: "/statistics", name: "statistics" });
  const history: Record<string, string>[] = [];
  const router = {
    push: vi.fn(({ query }: { query: Record<string, string> }) => {
      history.push({ ...route.query });
      route.query = query;
    }),
    replace: vi.fn(({ query }: { query: Record<string, string> }) => {
      route.query = query;
    }),
    back: vi.fn(() => {
      route.query = history.pop() ?? {};
    }),
    go: vi.fn(),
    forward: vi.fn(),
  };
  return { useRoute: () => route, useRouter: () => router, testRouter: router, testRoute: route };
});
const { testRouter, testRoute } = vueRouter as unknown as {
  testRouter: Record<"push" | "replace" | "back", Mock<(...args: unknown[]) => void>>;
  testRoute: { query: Record<string, string> };
};
// The stats popup is its own component with its own tests
vi.mock("@/components/ExerciseStats.vue", () => ({
  default: { name: "ExerciseStats", props: ["exercise", "isOpen"], template: '<div data-testid="exercise-stats">{{ exercise.name }}</div>' },
}));

describe("Statistics records", () => {
  let wrapper: VueWrapper<any>;

  afterEach(() => {
    vi.useRealTimers();
    wrapper?.unmount();
    testRoute.query = {};
  });

  const seed = () =>
    backend.seed({
      settings: { dominantArm: "right" },
      workouts: [
        {
          name: "Old",
          started: new Date(2025, 4, 2, 17),
          exercises: [
            {
              name: "Side Pressure",
              singleArm: true,
              sets: [
                { weight: 25, reps: 5, arm: "right" },
                { weight: 20, reps: 5, arm: "left" },
              ],
            },
            { name: "Bench Press", sets: [{ weight: 150, reps: 5 }] },
          ],
        },
        {
          name: "New",
          started: new Date(2026, 11, 7, 17),
          exercises: [
            {
              name: "Side Pressure",
              singleArm: true,
              sets: [
                { type: "warmup", weight: 40, reps: 5, arm: "right" },
                { weight: 29, reps: 1, arm: "right" },
                { weight: 27.5, reps: 5, arm: "right" },
              ],
            },
          ],
        },
      ],
    });

  const open = async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 11, 12), toFake: ["Date"] });
    seed();
    wrapper = mount(Statistics);
    await flushPromises();
    await wrapper.find('[data-testid="view-records"]').trigger("click");
    await flushPromises();
  };

  const table = (name: string) =>
    wrapper
      .find(`[data-testid="records-${name}"]`)
      .findAll('[data-testid="record-row"]')
      .map((row) => {
        // Every piece of text, spaced, as it reads on screen
        const walker = document.createTreeWalker(row.element, NodeFilter.SHOW_TEXT);
        const parts: string[] = [];
        while (walker.nextNode()) parts.push(walker.currentNode.textContent!.trim());
        return parts.filter(Boolean).join(" ");
      });

  it("follows the view in the address on the same page", async () => {
    await open();
    expect(wrapper.find('[data-testid="view-records"]').attributes("aria-selected")).toBe("true");
    // Back to the overview, or a link to it, without leaving Statistics
    testRoute.query = {};
    await flushPromises();
    expect(wrapper.find('[data-testid="view-overview"]').attributes("aria-selected")).toBe("true");
    testRoute.query = { view: "records" };
    await flushPromises();
    expect(wrapper.find('[data-testid="view-records"]').attributes("aria-selected")).toBe("true");
  });

  it("shows this year's records with the other arm dimmed", async () => {
    await open();
    expect(testRouter.replace).toHaveBeenCalledWith({ query: { view: "records" } });
    // The years with records, this year picked
    expect(wrapper.findAll('[role="radio"]').map((b) => b.text())).toEqual(["All", "2026", "2025"]);
    expect(wrapper.find('[data-testid="year-2026"]').attributes("aria-checked")).toBe("true");

    expect(wrapper.find('[data-testid="records-summary"]').text().replace(/\s+/g, " ")).toBe(
      "2 records set in 2026 across 1 exercise. Dimmed ones are older.",
    );
    // Bench Press had nothing new this year, the warm up is no record
    expect(wrapper.find('[data-testid="records-Bench Press"]').exists()).toBe(false);
    expect(table("Side Pressure")).toEqual([
      "1 rep max 29 kg star Dec 7 –",
      "5 rep max 27.5 kg star Dec 7 20 kg May 2",
    ]);
    const left = wrapper.find('[data-testid="records-Side Pressure"]').findAll('[data-testid="record-row"]')[1]!.findAll("[data-current]")[1]!;
    expect(left.attributes("data-current")).toBe("false");
    expect(left.classes()).toContain("opacity-45");
  });

  it("shows every standing record for all years", async () => {
    await open();
    await wrapper.find('[data-testid="year-all"]').trigger("click");
    await flushPromises();
    expect(wrapper.find('[data-testid="records-summary"]').text().replace(/\s+/g, " ")).toBe(
      "4 records standing, by rep count and arm.",
    );
    expect(table("Bench Press")).toEqual(["5 rep max 150 kg May 2, 2025"]);
    expect(wrapper.find('[data-testid="records-Bench Press"]').text()).not.toContain("star");
  });

  it("opens an exercise's stats", async () => {
    await open();
    await wrapper.find('[data-testid="records-Side Pressure"] [data-testid="records-open"]').trigger("click");
    expect(wrapper.find('[data-testid="exercise-stats"]').text()).toBe("Side Pressure");
    expect(testRoute.query).toEqual({ view: "records", stats: "Side Pressure" });

    // Back closes the stats and stays on the records
    testRouter.back();
    await flushPromises();
    expect(wrapper.find('[data-testid="exercise-stats"]').exists()).toBe(false);
    expect(testRoute.query).toEqual({ view: "records" });

    // Closing the stats goes back the step it pushed
    await wrapper.find('[data-testid="records-Side Pressure"] [data-testid="records-open"]').trigger("click");
    wrapper.findComponent({ name: "ExerciseStats" }).vm.$emit("close");
    await flushPromises();
    expect(wrapper.find('[data-testid="exercise-stats"]').exists()).toBe(false);
    expect(testRoute.query).toEqual({ view: "records" });
  });
});
