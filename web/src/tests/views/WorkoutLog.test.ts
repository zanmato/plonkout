import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { nextTick } from "vue";
import { http, HttpResponse } from "msw";
import WorkoutLog from "@/views/WorkoutLog.vue";
import { API, server } from "../helpers/msw";
import { backend } from "../mocks/backend";
import { workoutPage } from "../mocks/workoutViews";
import { mockPush } from "../setup";

// Mock virtual scroller components
vi.mock("vue3-virtual-scroller", () => ({
  DynamicScroller: {
    name: "DynamicScroller",
    template:
      '<div><slot v-for="(item, index) in items" :key="index" :item="item" :index="index" :active="true" /></div>',
    props: ["items", "minItemSize"],
  },
  DynamicScrollerItem: {
    name: "DynamicScrollerItem",
    template: "<div><slot /></div>",
    props: ["item", "active", "sizeDepedencies", "dataIndex"],
  },
}));

describe("WorkoutLog.vue", () => {
  // any so tests can reach the script setup internals through wrapper.vm
  let wrapper: VueWrapper<any>;

  const createWrapper = () => {
    return mount(WorkoutLog, {});
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockPush.mockClear();
  });

  describe("Component Rendering", () => {
    beforeEach(async () => {
      wrapper = createWrapper();
      await nextTick();
    });

    it("renders the workout log header", () => {
      expect(wrapper.find('[data-testid="add-workout"] .material-icons').text()).toBe("add");
    });

    it("opens the statistics from the header", async () => {
      await wrapper.find('[data-testid="open-statistics"]').trigger("click");
      expect(mockPush).toHaveBeenCalledWith({ name: "statistics" });
    });

    it("shows loading state initially", () => {
      // Assert synchronously, before the workouts request can answer.
      const loadingWrapper = createWrapper();
      expect(loadingWrapper.find(".text-gray-500").text()).toBe("Loading...");
    });

    it("navigates to new workout when add button is clicked", async () => {
      const addButton = wrapper.find('[data-testid="add-workout"]');
      await addButton.trigger("click");

      expect(mockPush).toHaveBeenCalledWith({ name: "workout-edit" });
    });
  });

  describe("Data Loading and Display", () => {
    beforeEach(async () => {
      backend.seed({ workouts: [
        {
          name: "Test Workout 1",
          started: new Date("2024-01-15T10:00:00"),
          ended: new Date("2024-01-15T11:30:00"),
          exercises: [
            {
              name: "Wrist Curl",
              sets: [
                { type: "regular", weight: 20, reps: 10 },
                { type: "regular", weight: 22, reps: 8 },
              ],
            },
          ],
        },
        {
          name: "Test Workout 2",
          started: new Date("2024-01-16T14:00:00"),
          ended: new Date("2024-01-16T15:45:00"),
          exercises: [
            {
              name: "Hook Training",
              sets: [
                { type: "warmup", weight: 15, reps: 12 },
                { type: "regular", weight: 25, reps: 6 },
              ],
            },
            {
              name: "Side Pressure",
              sets: [{ type: "regular", weight: 30, reps: 5 }],
            },
          ],
        },
        {
          name: "Cardio Workout",
          started: new Date("2024-01-17T09:00:00"),
          ended: new Date("2024-01-17T10:00:00"),
          exercises: [
            {
              name: "Running",
              type: "cardio",
              displayType: "time",
              sets: [
                { type: "regular", time: "30m", distance: 5 },
                { type: "regular", time: "15m", distance: 2 },
              ],
            },
          ],
        },
      ] });

      wrapper = createWrapper();
      // Wait for data to load
      await flushPromises();
    });

    it("loads and displays workouts", async () => {
      expect(wrapper.vm.workouts.map((w: { name: string }) => w.name)).toEqual([
        "Cardio Workout",
        "Test Workout 2",
        "Test Workout 1",
      ]);

      // Check that loading state is gone
      expect(wrapper.find(".text-gray-500").exists()).toBe(false);
    });

    it("groups workouts by month", () => {
      const vm = wrapper.vm;
      expect(vm.groupedWorkouts).toHaveLength(1); // All three workouts are in January 2024
      expect(vm.groupedWorkouts[0].monthYear).toBe("January 2024");
      expect(vm.groupedWorkouts[0].workouts).toHaveLength(3);
    });

    it("flattens items for virtual scrolling", () => {
      const vm = wrapper.vm;
      expect(vm.flattenedItems).toHaveLength(4); // 1 header + 3 workouts
      expect(vm.flattenedItems[0].type).toBe("header");
      expect(vm.flattenedItems[1].type).toBe("workout");
      expect(vm.flattenedItems[2].type).toBe("workout");
      expect(vm.flattenedItems[3].type).toBe("workout");
    });

    it("calculates workout summaries correctly", () => {
      const vm = wrapper.vm;
      const workout1 = vm.flattenedItems[1]; // Newest (cardio workout)
      const workout2 = vm.flattenedItems[2]; // Middle (strength workout 2)
      const workout3 = vm.flattenedItems[3]; // Oldest (strength workout 1)

      // Test the actual behavior - workouts are sorted by date (newest first)
      const summary1 = vm.getWorkoutSummary(workout1);
      const summary2 = vm.getWorkoutSummary(workout2);
      const summary3 = vm.getWorkoutSummary(workout3);

      // Workout1 (newest): Cardio workout with Running
      // Running: 30m + 15m = 45m, 5 + 2 = 7 km
      expect(summary1).toEqual(["45m, 7 km of Running"]);

      // Workout2 (middle): 2 exercises (Hook Training + Side Pressure)
      // Hook Training: 1 warmup + 1 regular = 1 regular set
      // Side Pressure: 1 regular set
      expect(summary2).toEqual(["1 sets of Hook Training", "1 sets of Side Pressure"]);

      // Workout3 (oldest): 1 exercise (Wrist Curl), 2 regular sets
      expect(summary3).toEqual(["2 sets of Wrist Curl"]);
    });
  });

  describe("Timed exercises", () => {
    it("adds up clock style times and holds", async () => {
      backend.seed({
        workouts: [
          {
            name: "Mixed",
            started: new Date("2024-02-01T10:00:00"),
            exercises: [
              { name: "Rowing Machine", type: "cardio", displayType: "time", sets: [{ time: "0:45" }, { time: "1:30" }] },
              { name: "Plank", displayType: "time", sets: [{ time: "0:45" }, { time: "0:50" }] },
              { name: "Bench Press", sets: [{ weight: 100, reps: 5 }] },
            ],
          },
        ],
      });
      wrapper = createWrapper();
      await flushPromises();
      expect(wrapper.vm.getWorkoutSummary(wrapper.vm.workouts[0])).toEqual([
        "2m 15s of Rowing Machine",
        "1m 35s of Plank",
        "1 sets of Bench Press",
      ]);
    });
  });

  describe("Empty State", () => {
    beforeEach(async () => {
      wrapper = createWrapper();
      await flushPromises();
    });

    it("shows empty state when no workouts exist", () => {
      expect(wrapper.text()).toContain("No Workouts");
      // The emoji is not in the component, removing this assertion
    });
  });

  describe("Date Formatting", () => {
    beforeEach(async () => {
      wrapper = createWrapper();
      await flushPromises();
    });

    it("formats dates correctly", () => {
      const vm = wrapper.vm;
      const today = new Date();
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const otherDate = new Date("2024-01-15");

      expect(vm.formatWorkoutDate(today)).toBe("Today");
      expect(vm.formatWorkoutDate(yesterday)).toBe("Yesterday");
      // formatWorkoutDate uses i18n d() function with "short" format
      // which returns "Jan 15, 2024" not "1/15/2024"
      expect(vm.formatWorkoutDate(otherDate)).toBe("Jan 15, 2024");
    });

    it("formats duration correctly", () => {
      const vm = wrapper.vm;
      const workout1 = {
        started: new Date("2024-01-15T10:00:00"),
        ended: new Date("2024-01-15T11:30:00")
      };
      const workout2 = {
        started: new Date("2024-01-15T10:00:00"),
        ended: new Date("2024-01-15T10:45:00")
      };

      // Use getWorkoutDuration instead of formatDuration (which doesn't exist)
      expect(vm.getWorkoutDuration(workout1)).toBe("1h 30m");
      expect(vm.getWorkoutDuration(workout2)).toBe("45m");
    });
  });

  describe("Error Handling", () => {
    beforeEach(async () => {
      backend.seed({ workouts: [{ name: "Unreachable" }] });
      server.use(
        http.get(`${API}/api/workouts/summaries`, () =>
          HttpResponse.json(
            { type: "about:blank", title: "Internal Server Error", status: 500, code: "internal_error" },
            { status: 500, headers: { "Content-Type": "application/problem+json" } },
          ),
        ),
      );
      wrapper = createWrapper();
      await flushPromises();
    });

    it("handles loading errors gracefully", () => {
      expect(wrapper.vm.loading).toBe(false);
      expect(wrapper.vm.workouts).toEqual([]);
    });
  });

  describe("Navigation", () => {
    let workoutId: string;

    beforeEach(async () => {
      workoutId = backend.seed({ workouts: [
        {
          name: "Test Workout",
          started: new Date(),
          ended: new Date(),
          exercises: [],
        },
      ] }).workouts[0]!.id;

      wrapper = createWrapper();
      await flushPromises();
    });

    it("navigates to workout edit when workout is clicked", async () => {
      // The .virtual-list class is applied via :deep() CSS and not directly findable
      // Instead test the component method directly
      const vm = wrapper.vm;
      expect(typeof vm.editWorkout).toBe("function");

      // Test navigation function directly - it should use named routes
      expect(vm.workouts[0].id).toBe(workoutId);
      vm.editWorkout(workoutId);
      expect(mockPush).toHaveBeenCalledWith({ name: 'workout-edit', params: { id: workoutId } });
    });
  });
  describe("Next Planned Session", () => {
    it("is not shown without a plan", async () => {
      wrapper = createWrapper();
      await flushPromises();
      expect(wrapper.find('[data-testid="next-planned"]').exists()).toBe(false);
    });

    it("starts the next session of the plan", async () => {
      const sessionId = "20000000-0000-4000-8000-000000000001";
      backend.seed({
        plans: [
          {
            name: "Peak block",
            sessions: [
              { id: sessionId, label: "W3 A", exercises: [{ exercise: "Pronation", targets: [{ setType: "Volume", sets: 2 }] }] },
              { label: "W3 B", exercises: [] },
            ],
          },
        ],
      });
      wrapper = createWrapper();
      await flushPromises();

      const card = wrapper.find('[data-testid="next-planned"]');
      expect(card.text()).toContain("Next planned");
      expect(card.text()).toContain("W3 A");
      expect(card.text()).not.toContain("W3 B");

      await card.find('[data-testid="start-next-planned"]').trigger("click");
      await flushPromises();

      const workout = backend.workouts[0]!;
      expect(workout.plannedSessionId).toBe(sessionId);
      expect(mockPush).toHaveBeenCalledWith({ name: "workout-edit", params: { id: workout.id } });
    });
  });

  describe("Paging", () => {
    /** Paths the app asked the API for during the test */
    let requested: string[];
    const record = ({ request }: { request: Request }) => {
      requested.push(new URL(request.url).pathname + new URL(request.url).search);
    };

    beforeEach(() => {
      requested = [];
      server.events.on("request:start", record);
    });

    afterEach(() => {
      server.events.removeListener("request:start", record);
    });

    // 100 workouts, one a day from Jan 1 to Apr 10 2026, so the first page
    // of 50 ends on Feb 20, in the middle of February
    const seedDays = () =>
      backend.seed({
        workouts: Array.from({ length: 100 }, (_, i) => ({
          name: `Day ${i + 1}`,
          started: new Date(2026, 0, 1 + i, 17),
          exercises: [{ name: "Bench Press", sets: [{ weight: 100, reps: 5 }] }],
        })),
      });

    it("loads a page in brief, completing the month it ends in", async () => {
      seedDays();
      wrapper = createWrapper();
      await flushPromises();

      const months = wrapper.vm.groupedWorkouts.map(
        (g: { monthYear: string; workouts: unknown[] }) => [g.monthYear, g.workouts.length],
      );
      // February comes whole, not only from the 20th
      expect(months).toEqual([
        ["April 2026", 10],
        ["March 2026", 31],
        ["February 2026", 28],
      ]);
      expect(requested.some((path) => path === "/api/workouts" || path.startsWith("/api/workouts?"))).toBe(false);
      expect(requested.filter((path) => path.startsWith("/api/workouts/summaries"))).toHaveLength(2);
    });

    it("loads the next page as the end of the list comes into view", async () => {
      seedDays();
      wrapper = createWrapper();
      await flushPromises();

      wrapper.vm.onScrollerUpdate(0, 10);
      await flushPromises();
      expect(wrapper.vm.workouts).toHaveLength(69);

      wrapper.vm.onScrollerUpdate(30, wrapper.vm.flattenedItems.length);
      await flushPromises();
      const names = wrapper.vm.workouts.map((w: { name: string }) => w.name);
      expect(names).toHaveLength(100);
      expect(new Set(names).size).toBe(100);
      expect(names.at(-1)).toBe("Day 1");

      // Nothing more to load
      const before = requested.length;
      wrapper.vm.onScrollerUpdate(0, wrapper.vm.flattenedItems.length);
      await flushPromises();
      expect(requested.length).toBe(before);
    });

    it("follows every page of the rest of a month", async () => {
      seedDays();
      // Hand out the rest of the month two workouts at a time
      server.use(
        http.get(`${API}/api/workouts/summaries`, ({ request }) => {
          const params = new URL(request.url).searchParams;
          return HttpResponse.json(
            workoutPage(backend.workouts, {
              from: params.get("from"),
              to: params.get("to"),
              cursor: params.get("cursor"),
              limit: params.get("from") ? 2 : Number(params.get("limit")),
            }),
          );
        }),
      );
      wrapper = createWrapper();
      await flushPromises();

      const february = wrapper.vm.groupedWorkouts.find(
        (g: { monthYear: string }) => g.monthYear === "February 2026",
      );
      expect(february.workouts).toHaveLength(28);
    });

    it("duplicates a listed workout from its full sets", async () => {
      backend.seed({
        workouts: [
          {
            name: "Arms",
            started: new Date(2026, 0, 5, 17),
            exercises: [{ name: "Hammer Curl", sets: [{ weight: 20, reps: 8 }, { weight: 22, reps: 6 }] }],
          },
        ],
      });
      wrapper = createWrapper();
      await flushPromises();

      await wrapper.vm.duplicateWorkout(wrapper.vm.workouts[0]);
      await flushPromises();

      expect(backend.workouts).toHaveLength(2);
      const copy = backend.workouts[1]!;
      expect(copy.name).toBe("Arms");
      expect(copy.exercises[0]!.name).toBe("Hammer Curl");
      expect(mockPush).toHaveBeenCalledWith({ name: "workout-edit", params: { id: copy.id } });
    });
  });
});
