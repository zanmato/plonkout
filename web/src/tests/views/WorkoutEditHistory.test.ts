import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import WorkoutEdit from "@/views/WorkoutEdit.vue";
import { server } from "../helpers/msw";
import { backend } from "../mocks/backend";

// The editor reads its mode from the route, so tests switch it
const route = vi.hoisted(() => ({ name: "workout-edit" }));

vi.mock("vue-router", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  useRoute: () => ({ params: {}, query: {}, path: "/", name: route.name }),
}));

// Shows what the editor hands each set, so the history lookups can be read
vi.mock("@/components/StrengthSetEditor.vue", () => ({
  default: {
    name: "StrengthSetEditor",
    template:
      '<div class="strength-set" :data-max="maxPercentage" :data-previous="previousReps" :data-rep-record="isRepRecord" :data-weight-record="isWeightRecord" />',
    props: ["set", "exercise", "setNumber", "weightUnit", "isWeightRecord", "isRepRecord", "previousReps", "highestReps", "maxPercentage", "target", "targetWeight"],
  },
}));

describe("WorkoutEdit history", () => {
  let wrapper: VueWrapper<any>;
  let requested: string[];
  const record = ({ request }: { request: Request }) => {
    const url = new URL(request.url);
    requested.push(decodeURIComponent(url.pathname + url.search).replaceAll("+", " "));
  };

  beforeEach(() => {
    route.name = "workout-edit";
    requested = [];
    server.events.on("request:start", record);
  });

  afterEach(() => {
    server.events.removeListener("request:start", record);
    wrapper?.unmount();
  });

  const seed = () =>
    backend.seed({
      exercises: [{ name: "Bench Press" }, { name: "Wrist Curl" }],
      workouts: [
        {
          name: "Old",
          started: new Date("2026-01-05T17:00:00Z"),
          exercises: [
            { name: "Bench Press", intensity: "heavy", sets: [{ weight: 100, reps: 5 }, { weight: 90, reps: 8 }] },
            { name: "Deadlift", sets: [{ weight: 200, reps: 3 }] },
          ],
        },
        {
          name: "Today",
          started: new Date("2026-01-12T17:00:00Z"),
          exercises: [{ name: "Bench Press", intensity: "heavy", sets: [{ weight: 100, reps: 6 }] }],
        },
      ],
      templates: [{ name: "Push", exercises: [{ name: "Bench Press", sets: [{ weight: 100 }] }] }],
    });

  it("fetches the history of the workout's own exercises, not every workout", async () => {
    const id = seed().workouts[1]!.id;
    wrapper = mount(WorkoutEdit, { props: { id }, global: { stubs: { ExerciseSelector: true } } });
    await flushPromises();

    const history = requested.filter((path) => path.startsWith("/api/exercises/history"));
    expect(history).toEqual([`/api/exercises/history?name=Bench Press&excludeWorkoutId=${id}`]);
    expect(requested.some((path) => /^\/api\/workouts(\?|$)/.test(path))).toBe(false);

    // 100 × 6 beats the 100 × 5 of last week, 100 is the heaviest so far
    const set = wrapper.find(".strength-set");
    expect(set.attributes("data-previous")).toBe("5");
    expect(set.attributes("data-rep-record")).toBe("true");
    expect(set.attributes("data-weight-record")).toBe("false");
    expect(set.attributes("data-max")).toBe("100%");
    expect(wrapper.text()).toContain("Last time (Jan 5, 2026):");
    expect(wrapper.text()).toContain("100×5, 90×8");
  });

  it("fetches the history of an exercise once it is added", async () => {
    const id = seed().workouts[1]!.id;
    wrapper = mount(WorkoutEdit, { props: { id }, global: { stubs: { ExerciseSelector: true } } });
    await flushPromises();

    wrapper.vm.addExercise(backend.exercises.find((e) => e.name === "Wrist Curl"));
    await flushPromises();

    const history = requested.filter((path) => path.startsWith("/api/exercises/history"));
    expect(history).toHaveLength(2);
    expect(history[1]).toContain("name=Wrist Curl");
    expect(history[1]).not.toContain("Bench Press");
  });

  it("fetches no history for a template", async () => {
    route.name = "template-edit";
    const id = seed().templates[0]!.id;
    wrapper = mount(WorkoutEdit, { props: { id }, global: { stubs: { ExerciseSelector: true } } });
    await flushPromises();

    expect(wrapper.vm.workout.exercises[0].name).toBe("Bench Press");
    expect(requested.some((path) => path.startsWith("/api/exercises/history"))).toBe(false);
    expect(requested.some((path) => /^\/api\/workouts(\?|$)/.test(path))).toBe(false);
  });

  it("names a template in the header", async () => {
    route.name = "template-edit";
    wrapper = mount(WorkoutEdit, { global: { stubs: { ExerciseSelector: true } } });
    await flushPromises();
    expect(wrapper.find("h1").text()).toBe("New Template");
    wrapper.unmount();

    const id = seed().templates[0]!.id;
    wrapper = mount(WorkoutEdit, { props: { id }, global: { stubs: { ExerciseSelector: true } } });
    await flushPromises();
    expect(wrapper.find("h1").text()).toBe("Edit Template");
  });
});
