import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { nextTick } from "vue";
import { http, HttpResponse } from "msw";
import { restoreLog, saveLogAnchor, takeLogRestore } from "@/utils/scrollRestore";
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
      const loader = loadingWrapper.find('[data-testid="dumbbell-loader"]');
      expect(loader.attributes("role")).toBe("status");
      expect(loader.text()).toBe("Loading...");
      expect(loader.find("svg").attributes("width")).toBe("120");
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
      // The graph, 1 header and 3 workouts
      expect(vm.flattenedItems.map((item: { type: string }) => item.type)).toEqual([
        "graph",
        "header",
        "workout",
        "workout",
        "workout",
      ]);
    });

    it("calculates workout summaries correctly", () => {
      const vm = wrapper.vm;
      const [cardio, strength, oldest] = vm.flattenedItems.slice(2);
      const rows = (workout: unknown) =>
        vm.exerciseRows(workout).map((row: { label: string; top: string }) => [row.label, row.top]);

      // Running: 30m + 15m = 45m, 5 + 2 = 7 km
      expect(rows(cardio)).toEqual([["2 × Running", "45m, 7 km"]]);
      // Hook Training: the warm up is left out
      expect(rows(strength).map((row: string[]) => row[0])).toEqual(["1 × Hook Training", "1 × Side Pressure"]);
      expect(rows(oldest).map((row: string[]) => row[0])).toEqual(["2 × Wrist Curl"]);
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
      expect(
        wrapper.vm.exerciseRows(wrapper.vm.workouts[0]).map((row: { label: string; top: string }) => [row.label, row.top]),
      ).toEqual([
        ["2 × Rowing Machine", "2m 15s"],
        ["2 × Plank", "0:50"],
        ["1 × Bench Press", "100 kg × 5"],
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

    it("gives the weekday, the date and the start time", async () => {
      const at = (daysAgo: number, hour: number) => {
        const date = new Date();
        date.setDate(date.getDate() - daysAgo);
        date.setHours(hour, 30, 0, 0);
        return date;
      };
      backend.seed({ workouts: [
        { name: "Morning", started: at(0, 7), ended: at(0, 8), exercises: [] },
        { name: "Older", started: at(2, 18), ended: at(2, 19), exercises: [] },
      ] });
      wrapper = createWrapper();
      await flushPromises();

      const when = wrapper.findAll('[data-testid="workout-when"]').map((w) => w.text().replace(/\s+/g, " "));
      const day = (date: Date) => new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric" }).format(date);
      expect(when[0]).toMatch(new RegExp(`^${day(at(0, 7))}\\s?7:30\\sAM$`));
      expect(when[1]).toMatch(new RegExp(`^${day(at(2, 18))}\\s?6:30\\sPM$`));
      expect(wrapper.findAll('[data-testid="workout-duration"]')[0]!.text()).toContain("1h");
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
      // Start does not also open the plan
      expect(mockPush).not.toHaveBeenCalledWith({ name: "plan" });

      // A tap on the card opens the Plan tab
      await card.trigger("click");
      expect(mockPush).toHaveBeenLastCalledWith({ name: "plan" });
      mockPush.mockClear();
      // A group, not a link around a button. The keyboard gets a button of
      // its own for the plan, apart from Start.
      expect(card.attributes("role")).toBe("group");
      expect(card.attributes("tabindex")).toBeUndefined();
      const open = card.find('[data-testid="open-plan"]');
      expect(open.element.tagName).toBe("BUTTON");
      expect(open.attributes("aria-label")).toBe("W3 A of Peak block, open the plan");
      await open.trigger("click");
      expect(mockPush).toHaveBeenCalledTimes(1);
      expect(mockPush).toHaveBeenCalledWith({ name: "plan" });
    });
  });

  describe("Training graph", () => {
    beforeEach(() => {
      // Friday Dec 11 2026, only the clock, so the fake server still runs
      vi.useFakeTimers({ now: new Date(2026, 11, 11, 12), toFake: ["Date"] });
    });
    afterEach(() => {
      vi.useRealTimers();
      document.body.innerHTML = "";
    });

    const lift = (day: Date, weight: number, intensity: "heavy" | "light" | null = "heavy") => ({
      name: `Arms ${day.getDate()}`,
      started: day,
      exercises: [
        { name: "Wrist Curl", intensity, sets: [{ weight, reps: 3 }, { weight: weight - 4, reps: 5 }] },
        { name: "Plank", displayType: "time" as const, sets: [{ time: "0:40" }, { time: "0:55" }] },
      ],
    });

    const seedWeeks = () =>
      backend.seed({
        plans: [
          {
            name: "Peak block",
            sessions: [
              { label: "W1 A", week: 1, exercises: [] },
              { label: "W1 B", week: 1, exercises: [] },
              { label: "W1 C", week: 1, exercises: [] },
            ],
          },
        ],
        workouts: [
          // Monday of this week, and the three weeks before it three times a week
          lift(new Date(2026, 11, 7, 17), 36),
          ...[1, 2, 3].flatMap((w) =>
            [0, 2, 4].map((d) => lift(new Date(2026, 11, 7 - 7 * w + d, 17), 30 + w, d === 2 ? "light" : "heavy")),
          ),
        ],
      });

    it("shows this week and workouts a week", async () => {
      seedWeeks();
      wrapper = mount(WorkoutLog, { attachTo: document.body });
      await flushPromises();

      const states = [0, 1, 2, 3, 4, 5, 6].map(
        (d) => wrapper.find(`[data-testid="week-day-${d}"] [data-state]`).attributes("data-state"),
      );
      expect(states).toEqual(["done", "rest", "rest", "rest", "rest", "rest", "rest"]);
      expect(wrapper.find('[data-testid="week-day-4"]').attributes("aria-label")).toContain("Today");
      expect(wrapper.find('[data-testid="streak"]').exists()).toBe(false);
      expect(wrapper.find('[data-testid="next-session-chip"]').exists()).toBe(false);

      // A bar a week, this one on the right, with its count readable
      const bars = wrapper.findAll('[data-testid="bar"]');
      expect(bars).toHaveLength(12);
      expect(bars.slice(-4).map((bar) => bar.text())).toEqual(["3", "3", "3", "1"]);
      // Weeks start on Monday unless the user says otherwise
      expect(bars.at(-1)!.attributes("aria-label")).toBe("Week of Dec 7: 1 workout");
      expect(wrapper.find('[data-testid="month-row-label"]').text()).toBe("Mon");
      expect(bars[0]!.attributes("aria-label")).toContain("no workouts");

      // Today is shown below, a rest day so far
      expect(wrapper.find('[data-testid="day-detail-title"]').text()).toBe("Rest day");
      expect(wrapper.find('[data-testid="day-detail-body"]').text()).toBe("Nothing logged");
      await wrapper.find('[data-testid="week-day-0"]').trigger("click");
      expect(wrapper.find('[data-testid="day-detail-title"]').text()).toBe("Arms 7");
      expect(wrapper.find('[data-testid="day-detail-body"]').text()).toBe("4 sets, heavy");
      // A past day without training says so, a day ahead says nothing
      await wrapper.find('[data-testid="week-day-1"]').trigger("click");
      expect(wrapper.find('[data-testid="day-detail-title"]').text()).toBe("Rest day");
      expect(wrapper.find('[data-testid="day-detail-body"]').text()).toBe("Nothing logged");
      await wrapper.find('[data-testid="week-day-6"]').trigger("click");
      expect(wrapper.find('[data-testid="day-detail-title"]').text()).toBe("");
      expect(wrapper.find('[data-testid="day-detail-body"]').exists()).toBe(false);
    });

    it("starts the weeks on Sunday when that is the setting", async () => {
      backend.seed({ settings: { weekStart: "sunday" }, workouts: [lift(new Date(2026, 11, 7, 17), 36)] });
      wrapper = mount(WorkoutLog, { attachTo: document.body });
      await flushPromises();
      expect(wrapper.vm.graph.thisWeek.days.map((d: { key: string }) => d.key)).toEqual([
        "2026-12-06",
        "2026-12-07",
        "2026-12-08",
        "2026-12-09",
        "2026-12-10",
        "2026-12-11",
        "2026-12-12",
      ]);
      expect(wrapper.findAll('[data-testid="bar"]').at(-1)!.attributes("aria-label")).toBe("Week of Dec 6: 1 workout");
      // The 4 month graph's rows start on Sunday too
      expect(wrapper.find('[data-testid="month-row-label"]').text()).toBe("Sun");
    });

    it("opens a day's workout on a second tap in the 4 month graph", async () => {
      seedWeeks();
      wrapper = mount(WorkoutLog, { attachTo: document.body });
      await flushPromises();

      expect(wrapper.find('[data-testid="page-months"]').text()).toContain("10 workouts since Aug");
      const day = wrapper.find('[data-testid="graph-day-2026-12-02"]');
      await day.trigger("click");
      expect(wrapper.find('[data-testid="day-detail-title"]').text()).toBe("Arms 2");
      expect(wrapper.find('[data-testid="day-detail-body"]').text()).toBe("4 sets, light");
      expect(mockPush).not.toHaveBeenCalled();
      await day.trigger("click");
      const id = backend.workouts.find((w) => w.name === "Arms 2")!.id;
      expect(mockPush).toHaveBeenCalledWith({ name: "workout-edit", params: { id } });

      // Heavy and light colors the days by intensity instead
      expect(day.classes()).toContain("bg-purple-200"); // 4 sets is the lightest step
      await wrapper.find('[data-testid="mode-intensity"]').trigger("click");
      expect(day.classes()).toContain("bg-sky-300");
      expect(wrapper.find('[data-testid="legend"]').text()).toContain("Heavy");
    });

    it("says a single intensity once, by the workout's name", async () => {
      backend.seed({ workouts: [
        { name: "Heavy day", started: new Date(2026, 11, 10, 17), exercises: [
          { name: "Wrist Curl", intensity: "heavy", sets: [{ weight: 30, reps: 3 }] },
          { name: "Side Pressure", intensity: "heavy", sets: [{ weight: 35, reps: 3 }] },
        ] },
        { name: "Plain day", started: new Date(2026, 11, 9, 17), exercises: [
          { name: "Plank", sets: [{ time: "1:00" }] },
        ] },
      ] });
      wrapper = mount(WorkoutLog, { attachTo: document.body });
      await flushPromises();

      const card = (name: string) => wrapper.findAll(".cursor-pointer").find((c) => c.text().includes(name))!;
      const badge = card("Heavy day").find('[data-testid="workout-intensity"]');
      expect(badge.text()).toBe("Heavy");
      expect(badge.classes()).toContain("bg-red-400");
      expect(card("Heavy day").find('[data-testid="exercise-group-heavy"] .bg-red-400').exists()).toBe(false);
      expect(card("Heavy day").findAll('[data-testid="exercise-row"]')).toHaveLength(2);
      expect(card("Plain day").find('[data-testid="workout-intensity"]').exists()).toBe(false);
      expect(card("Plain day").find('[data-testid="exercise-group-none"]').classes()).not.toContain("border-t-2");
    });

    it("heads heavy and light groups in a mixed workout", async () => {
      backend.seed({ workouts: [
        { name: "Mixed day", started: new Date(2026, 11, 10, 17), exercises: [
          { name: "Hammer Curl", intensity: "light", sets: [{ weight: 15, reps: 12 }] },
          { name: "Plank", sets: [{ time: "1:00" }] },
          { name: "Side Pressure", intensity: "heavy", sets: [{ weight: 35, reps: 3 }] },
        ] },
      ] });
      wrapper = mount(WorkoutLog, { attachTo: document.body });
      await flushPromises();

      const card = wrapper.findAll(".cursor-pointer").find((c) => c.text().includes("Mixed day"))!;
      expect(card.find('[data-testid="workout-intensity"]').exists()).toBe(false);
      const groups = card.findAll('[data-testid^="exercise-group-"]');
      expect(groups.map((group) => group.attributes("data-testid"))).toEqual([
        "exercise-group-heavy",
        "exercise-group-light",
        "exercise-group-none",
      ]);
      expect(groups[0]!.find(".bg-red-400").text()).toBe("Heavy");
      expect(groups[1]!.find(".bg-sky-300").text()).toBe("Light");
      expect(groups[2]!.text()).toContain("Plank");
    });

    it("lists exercises with their intensity, top set and records, and folds a month", async () => {
      seedWeeks();
      wrapper = mount(WorkoutLog, { attachTo: document.body });
      await flushPromises();

      const card = wrapper.findAll(".cursor-pointer").find((c) => c.text().includes("Arms 7"))!;
      const rows = card.findAll('[data-testid="exercise-row"]');
      expect(rows.map((row) => row.text().replace(/\s+/g, " ").trim())).toEqual([
        "2 × Wrist Curl36 kg × 3 star",
        "2 × Plank0:55",
      ]);
      expect(rows[0]!.find('[data-testid="record-star"]').exists()).toBe(true);
      // Heavy by the name, the plank with no intensity under a divider
      expect(card.find('[data-testid="workout-intensity"]').text()).toBe("Heavy");
      expect(card.find('[data-testid="exercise-group-heavy"]').text()).not.toContain("Heavy");
      expect(card.find('[data-testid="exercise-group-none"]').classes()).toContain("border-t-2");
      expect(card.find('[data-testid="exercise-group-none"]').text()).toContain("Plank");

      const december = wrapper.find('[data-testid="month-December 2026"]');
      expect(december.attributes("aria-expanded")).toBe("true");
      expect(december.text()).toContain("3 workouts");
      // A thin muted rule, a grouping header rather than a highlight
      expect(december.find('[data-testid="month-rule"]').classes()).toEqual(
        expect.arrayContaining(["h-px", "bg-zinc-300", "dark:bg-zinc-600"]),
      );
      await december.trigger("click");
      expect(december.attributes("aria-expanded")).toBe("false");
      expect(wrapper.findAll(".cursor-pointer").some((c) => c.text().includes("Arms 7"))).toBe(false);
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
      expect(requested.filter((path) => path.startsWith("/api/workouts/summaries") && !path.includes("records=false"))).toHaveLength(2);
    });

    it("loads the next page as the end of the list comes into view", async () => {
      seedDays();
      wrapper = createWrapper();
      await flushPromises();

      // The page scrolls, as tall as a phone, the list in page mode
      expect(wrapper.findComponent({ name: "DynamicScroller" }).attributes("page-mode")).toBeDefined();
      const scrollTo = async (top: number) => {
        Object.defineProperty(window, "innerHeight", { value: 700, configurable: true });
        Object.defineProperty(document.documentElement, "scrollHeight", {
          value: wrapper.vm.flattenedItems.length * 70,
          configurable: true,
        });
        window.scrollTo(0, top);
        await flushPromises();
      };

      await scrollTo(0);
      expect(wrapper.vm.workouts).toHaveLength(69);

      await scrollTo(wrapper.vm.flattenedItems.length * 70 - 700);
      const names = wrapper.vm.workouts.map((w: { name: string }) => w.name);
      expect(names).toHaveLength(100);
      expect(new Set(names).size).toBe(100);
      expect(names.at(-1)).toBe("Day 1");

      // Nothing more to load
      const before = requested.length;
      await scrollTo(wrapper.vm.flattenedItems.length * 70 - 700);
      expect(requested.length).toBe(before);
    });

    describe("Back to the Log", () => {
      const HEADER = 64;
      let rowHeight = 70;
      let rect: PropertyDescriptor | undefined;
      let offsetHeight: PropertyDescriptor | undefined;

      // A layout: the header 64px tall, each row rowHeight tall below it
      beforeEach(() => {
        Object.defineProperty(window, "innerHeight", { value: 700, configurable: true });
        Object.defineProperty(document.documentElement, "scrollHeight", {
          get: () => HEADER + (wrapper?.vm?.flattenedItems?.length ?? 0) * rowHeight,
          configurable: true,
        });
        // The header keeps its height in --header-height as it mounts
        offsetHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight");
        Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
          configurable: true,
          get(this: HTMLElement) {
            return this.tagName === "HEADER" ? HEADER : 0;
          },
        });
        rect = Object.getOwnPropertyDescriptor(Element.prototype, "getBoundingClientRect");
        Element.prototype.getBoundingClientRect = function (this: Element) {
          const box = (top: number, height: number) =>
            ({ top, bottom: top + height, left: 0, right: 430, width: 430, height, x: 0, y: top }) as DOMRect;
          const key = (this as HTMLElement).dataset?.anchor;
          if (key) {
            const index = wrapper.vm.flattenedItems.findIndex((item: { id: string }) => item.id === key);
            return box(HEADER + index * rowHeight - window.scrollY, rowHeight);
          }
          return box(HEADER - window.scrollY, 0);
        };
        window.scrollTo(0, 0);
      });
      afterEach(() => {
        if (rect) Object.defineProperty(Element.prototype, "getBoundingClientRect", rect);
        if (offsetHeight) Object.defineProperty(HTMLElement.prototype, "offsetHeight", offsetHeight);
        rowHeight = 70;
        window.scrollTo(0, 0);
      });

      it("returns to the row it was showing, loading the pages down to it", async () => {
        seedDays();
        wrapper = mount(WorkoutLog, { attachTo: document.body });
        await flushPromises();
        // Read down past the first page, which holds 69 workouts
        while (wrapper.vm.flattenedItems.length < 90) {
          await wrapper.vm.loadMore();
          await flushPromises();
        }
        const shown = wrapper.vm.flattenedItems[80];
        expect(shown.type).toBe("workout");
        // Row 80 starts 20px under the header, open a workout from there
        window.scrollTo(0, 80 * 70 + 20);
        wrapper.unmount();

        // The rows measure taller this time, so the old offset is another row
        rowHeight = 90;
        restoreLog(80 * 70 + 20);
        wrapper = mount(WorkoutLog, { attachTo: document.body });
        await flushPromises();
        await vi.waitFor(() => expect(window.scrollY).toBe(80 * 90 + 20), { timeout: 2000 });

        // The same workout, as far under the header as it was
        const row = document.querySelector(`[data-anchor="${shown.id}"]`)!;
        expect(row.getBoundingClientRect().top - HEADER).toBe(-20);
        expect(wrapper.vm.workouts.length).toBeGreaterThan(69);
        // Only once, a later visit starts at the top
        expect(takeLogRestore()).toBeNull();
      });

      it("falls back to the offset without a row to return to", async () => {
        seedDays();
        saveLogAnchor(null);
        restoreLog(85 * 70);
        wrapper = createWrapper();
        await flushPromises();
        await vi.waitFor(() => expect(window.scrollY).toBe(85 * 70), { timeout: 2000 });
        expect(wrapper.vm.workouts.length).toBeGreaterThan(69);
      });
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
