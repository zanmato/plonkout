import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import WorkoutEdit from "@/views/WorkoutEdit.vue";
import { backend } from "../mocks/backend";
import { useRestTimer } from "@/composables/useRestTimer";

// The editor reads its mode from the route, so tests switch it
const route = vi.hoisted(() => ({ name: "workout-edit" }));

vi.mock("vue-router", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  useRoute: () => ({ params: {}, query: {}, path: "/", name: route.name }),
}));

describe("WorkoutEdit sets: done, rest, set types and warm ups", () => {
  let wrapper: VueWrapper<any>;

  beforeEach(() => {
    route.name = "workout-edit";
  });

  afterEach(() => {
    wrapper?.unmount();
    document.body.innerHTML = "";
  });

  const seed = () =>
    backend.seed({
      settings: { weightUnit: "kg", restSeconds: 90 },
      exercises: [{ name: "Wrist Curl" }],
      workouts: [
        {
          name: "Arms",
          started: new Date("2026-12-11T17:00:00Z"),
          exercises: [
            {
              name: "Wrist Curl",
              sets: [
                { weight: 34, reps: 3 },
                { weight: 34, reps: 3 },
              ],
            },
          ],
        },
      ],
    });

  const open = async () => {
    const id = seed().workouts[0]!.id;
    wrapper = mount(WorkoutEdit, { props: { id }, attachTo: document.body, global: { stubs: { ExerciseSelector: true } } });
    await flushPromises();
    return id;
  };

  const sets = () => wrapper.vm.workout.exercises[0].sets;
  const badges = () => wrapper.findAll('[data-testid="set-badge"]').map((b) => b.text());

  it("ticks a set off, starts rest and saves done", async () => {
    const id = await open();
    const rest = useRestTimer();
    // Sets without a target have no Done button, they count as logged once filled in
    expect(wrapper.find('[data-testid="set-done"]').exists()).toBe(false);

    // As planned and the hold stopwatch still tick a set off
    wrapper.vm.toggleDone(0, 0);
    expect(sets()[0].done).toBe(true);
    expect(rest.active.value).toBe(true);
    expect(rest.state.exercise).toBe("Wrist Curl");
    expect(rest.state.total).toBe(90);
    // Both sets are filled in, so none is left to name
    expect(rest.state.next).toBe("");

    await wrapper.vm.saveWorkout();
    expect(backend.workouts.find((w) => w.id === id)!.exercises[0]!.sets.map((s) => s.done ?? false)).toEqual([true, false]);

    // Ticking again undoes it
    wrapper.vm.toggleDone(0, 0);
    expect(sets()[0].done).toBe(false);
  });

  it("does not start rest when auto start is off", async () => {
    backend.seed({ settings: { restAutoStart: false } });
    await open();
    wrapper.vm.toggleDone(0, 1);
    expect(sets()[1].done).toBe(true);
    expect(useRestTimer().active.value).toBe(false);
  });

  it("picks a set type from the list a long press opens", async () => {
    vi.useFakeTimers();
    try {
      await open();
      const badge = wrapper.findAll('[data-testid="set-badge"]')[1]!;
      await badge.trigger("pointerdown");
      vi.advanceTimersByTime(450);
      await badge.trigger("pointerup");
      await flushPromises();
      const sheet = document.querySelector('[data-testid="set-type-sheet"]');
      expect(sheet?.textContent).toContain("To failure");
      (document.querySelector('[data-testid="set-type-failure"]') as HTMLElement).click();
      await flushPromises();
    } finally {
      vi.useRealTimers();
    }
    expect(sets()[1].type).toBe("failure");
    // RPE 10 is hinted, not written down
    expect(sets()[1].rpe).toBeNull();
    expect(document.querySelector('[data-testid="set-type-sheet"]')).toBeNull();
    expect(badges()).toEqual(["1", "F"]);

    // A drop set after it, and volume counts every set but warm ups
    wrapper.vm.workout.exercises[0].sets.push({ ...sets()[1], type: "drop", weight: 20, reps: 8, rpe: null });
    wrapper.vm.workout.exercises[0].sets.unshift({ ...sets()[0], type: "warmup", weight: 10, reps: 10 });
    await flushPromises();
    // The warm up is filled in, so it is logged and folds
    expect(badges()).toEqual(["1", "F", "D"]);
    expect(wrapper.text()).toContain(`${34 * 3 * 2 + 20 * 8} kg`);
  });

  it("keeps an RPE 10 when a set no longer goes to failure", async () => {
    await open();
    Object.assign(sets()[1], { type: "failure", rpe: 10 });
    wrapper.vm.setTypePicker = { exerciseIndex: 0, setIndex: 1 };
    await flushPromises();
    (document.querySelector('[data-testid="set-type-regular"]') as HTMLElement).click();
    await flushPromises();
    // The user may have typed it, so it stays
    expect([sets()[1].type, sets()[1].rpe]).toEqual(["regular", 10]);
  });

  it("takes back the rest when the set that started it is undone", async () => {
    await open();
    const rest = useRestTimer();
    wrapper.vm.toggleDone(0, 0);
    wrapper.vm.toggleDone(0, 1);
    // Undoing the first set leaves the second one's rest
    wrapper.vm.toggleDone(0, 0);
    expect(rest.active.value).toBe(true);
    wrapper.vm.toggleDone(0, 1);
    expect(rest.active.value).toBe(false);

    // Also after a reload, when the editor is a new one
    wrapper.vm.toggleDone(0, 1);
    expect(rest.active.value).toBe(true);
    await wrapper.vm.saveWorkout();
    wrapper.unmount();
    const id = wrapper.props("id");
    wrapper = mount(WorkoutEdit, { props: { id }, attachTo: document.body, global: { stubs: { ExerciseSelector: true } } });
    await flushPromises();
    expect(sets()[1].done).toBe(true);
    wrapper.vm.toggleDone(0, 1);
    expect(rest.active.value).toBe(false);
  });

  it("starts or restarts the rest from the exercise header", async () => {
    await open();
    const rest = useRestTimer();
    const button = wrapper.find('[data-testid="rest-start-0"]');
    expect(button.attributes("aria-label")).toBe("Start rest");
    expect(button.find(".material-icons").text()).toBe("timer");

    // Names the first set not filled in yet
    sets()[1].reps = null;
    await button.trigger("click");
    expect([rest.active.value, rest.state.exercise, rest.state.next]).toEqual([true, "Wrist Curl", "Set 2"]);

    // Again while another rest runs starts this one over
    rest.start("Plank", "", 5);
    await button.trigger("click");
    expect(rest.state.exercise).toBe("Wrist Curl");
    expect(rest.state.endsAt! - Date.now()).toBeGreaterThan(80_000);
  });

  it("puts the start and end times side by side", async () => {
    await open();
    const times = wrapper.find('[data-testid="workout-times"]');
    expect(times.classes()).toContain("grid-cols-2");
    expect(times.findAll('input[type="datetime-local"]')).toHaveLength(2);
  });

  it("keeps a rest with its set when warm ups shift the sets, also after a reload", async () => {
    await open();
    const rest = useRestTimer();
    const warmup = (weight: number) => ({ ...sets()[0], type: "warmup", weight, reps: 5, done: true });
    wrapper.vm.toggleDone(0, 0);
    wrapper.vm.toggleDone(0, 1);
    // A warm up up front moves the first set into the second set's place
    sets().unshift(warmup(20));
    wrapper.vm.toggleDone(0, 1);
    expect(rest.active.value).toBe(true);
    wrapper.vm.toggleDone(0, 2);
    expect(rest.active.value).toBe(false);

    // After a reload the rest goes by the set, not by where it stands
    wrapper.vm.toggleDone(0, 1);
    wrapper.vm.toggleDone(0, 2);
    expect(rest.active.value).toBe(true);
    await wrapper.vm.saveWorkout();
    wrapper.unmount();
    wrapper = mount(WorkoutEdit, { props: { id: wrapper.props("id") }, attachTo: document.body, global: { stubs: { ExerciseSelector: true } } });
    await flushPromises();
    // The warm up goes again, which moves the set back a place
    sets().splice(0, 1);
    await flushPromises();
    expect([sets()[0].done, sets()[1].done]).toEqual([true, true]);
    wrapper.vm.toggleDone(0, 0);
    expect(rest.active.value).toBe(true);
    wrapper.vm.toggleDone(0, 1);
    expect(rest.active.value).toBe(false);
  });

  it("gives drop sets no record stars", async () => {
    await open();
    sets().push({ ...sets()[1], type: "drop", weight: 50, reps: 3 });
    await flushPromises();
    const editors = wrapper.findAllComponents({ name: "StrengthSetEditor" });
    expect(editors[0]!.props("isWeightRecord")).toBe(true);
    expect(editors[2]!.props("isWeightRecord")).toBe(false);
    expect(editors[2]!.props("isRepRecord")).toBe(false);
  });

  it("ramps each arm of a single arm exercise to its own working weight", async () => {
    backend.seed({
      settings: { dominantArm: "right" },
      workouts: [
        {
          name: "Side",
          started: new Date("2026-12-10T17:00:00Z"),
          exercises: [
            {
              name: "Side Pressure",
              singleArm: true,
              sets: [
                { weight: 40, reps: 3, arm: "right" },
                { weight: 25, reps: 3, arm: "left" },
              ],
            },
          ],
        },
      ],
    });
    const id = backend.workouts.find((w) => w.name === "Side")!.id;
    wrapper = mount(WorkoutEdit, { props: { id }, attachTo: document.body, global: { stubs: { ExerciseSelector: true } } });
    await flushPromises();
    // The rest sheet's next set names the arm once, for a set not filled in yet
    expect(wrapper.vm.nextSetLabel(wrapper.vm.workout.exercises[0], 0)).toBe("");
    sets()[1].reps = null;
    expect(wrapper.vm.nextSetLabel(wrapper.vm.workout.exercises[0], 0)).toBe("Set 1 · Left");
    await wrapper.find('[data-testid="warmup-chip-0"]').trigger("click");
    await flushPromises();
    expect(document.body.textContent).toContain("Warm up each arm");

    // The dominant arm first, each group as many steps, each to its own weight
    const groups = [...document.querySelectorAll('[data-testid="warmup-group"]')];
    expect(groups.map((g) => g.getAttribute("data-arm"))).toEqual(["right", "left"]);
    expect(groups[0]!.textContent).toContain("Right to 40 kg");
    expect(groups[1]!.textContent).toContain("Left to 25 kg");
    const weights = (group: Element) =>
      [...group.querySelectorAll('[data-testid="warmup-step"]')].map((li) => Number(/(\d+(\.\d+)?) kg/.exec(li.textContent!)![1]));
    expect(weights(groups[0]!)).toHaveLength(4);
    expect(weights(groups[1]!)).toHaveLength(4);
    expect(Math.max(...weights(groups[0]!))).toBeLessThan(40);
    expect(Math.max(...weights(groups[0]!))).toBeGreaterThan(25);
    expect(Math.max(...weights(groups[1]!))).toBeLessThan(25);

    // Ticking a step logs it for that arm only
    (groups[1]!.querySelector('[data-testid="warmup-tick-4"]') as HTMLElement).click();
    await flushPromises();
    expect(sets().filter((s: any) => s.type === "warmup").map((s: any) => s.arm)).toEqual(["left"]);

    (document.querySelector('[data-testid="warmup-log-all"]') as HTMLElement).click();
    await flushPromises();
    const warmups = sets().filter((s: any) => s.type === "warmup");
    expect(warmups).toHaveLength(8);
    expect(warmups.filter((s: any) => s.arm === "right").every((s: any) => s.weight < 40)).toBe(true);
    expect(warmups.filter((s: any) => s.arm === "left").every((s: any) => s.weight < 25)).toBe(true);
    // Each arm's warm ups stay together, the dominant arm's first, lighter first
    const arms = warmups.map((s: any) => s.arm);
    expect(arms).toEqual(["right", "right", "right", "right", "left", "left", "left", "left"]);
    expect(warmups.slice(0, 4).map((s: any) => s.weight)).toEqual([...weights(groups[0]!)].sort((a, b) => a - b));

    // The fold row shows both arms
    const summary = wrapper.find('[data-testid="warmup-summary-0"]').text();
    expect(summary).toContain("8 warm ups");
    expect(summary).toMatch(/R \d+ to \d+ kg · L \d+ to \d+ kg/);
    await wrapper.find('[data-testid="warmup-summary-0"]').trigger("click");
    expect(badges().slice(0, 5)).toEqual(["W1R", "W2R", "W3R", "W4R", "W1L"]);
  });

  it("logs a warm up ramp before the working sets and folds it", async () => {
    await open();
    await wrapper.find('[data-testid="warmup-chip-0"]').trigger("click");
    await flushPromises();
    const sheet = document.querySelector('[data-testid="warmup-sheet"]')!;
    expect(sheet.textContent).toContain("Steps up to the first working set");
    expect(document.body.textContent).toContain("Warm up to 34 kg");
    // Four steps by default, rounded to whole kilos for a light lift
    const steps = () => [...document.querySelectorAll('[data-testid="warmup-step"]')].map((li) => li.textContent!.replace(/\s+/g, " "));
    expect(steps()).toHaveLength(4);
    expect(steps()[0]).toContain("40%14 kg × 8");

    (document.querySelector('[data-testid="warmup-tick-1"]') as HTMLElement).click();
    await flushPromises();
    expect(sets().map((s: any) => [s.type, s.weight, s.reps])).toEqual([
      ["warmup", 20, 5],
      ["regular", 34, 3],
      ["regular", 34, 3],
    ]);
    // Ticking a lighter step puts it first, ticking again takes it out
    (document.querySelector('[data-testid="warmup-tick-0"]') as HTMLElement).click();
    await flushPromises();
    expect(sets().slice(0, 2).map((s: any) => s.weight)).toEqual([14, 20]);
    (document.querySelector('[data-testid="warmup-tick-0"]') as HTMLElement).click();
    await flushPromises();
    expect(sets()[0].weight).toBe(20);

    // Five steps, then log the rest of them
    (document.querySelector('[data-testid="warmup-count-5"]') as HTMLElement).click();
    await flushPromises();
    (document.querySelector('[data-testid="warmup-log-all"]') as HTMLElement).click();
    await flushPromises();
    expect(document.querySelector('[data-testid="warmup-sheet"]')).toBeNull();
    const warmups = sets().filter((s: any) => s.type === "warmup");
    expect(warmups.map((s: any) => s.weight)).toEqual([12, 17, 20, 22, 27, 31]);
    expect(warmups.every((s: any) => s.done)).toBe(true);

    // The done warm ups fold into one row that opens
    const summary = wrapper.find('[data-testid="warmup-summary-0"]');
    expect(summary.text()).toContain("6 warm ups");
    expect(summary.text()).toContain("12 to 31 kg");
    expect(badges()).toEqual(["1", "2"]);
    await summary.trigger("click");
    expect(badges()).toEqual(["W1", "W2", "W3", "W4", "W5", "W6", "1", "2"]);
  });

  it("has no ticking off, rest or warm ups in a template", async () => {
    route.name = "template-edit";
    const id = backend.seed({
      templates: [{ name: "Arms", exercises: [{ name: "Wrist Curl", sets: [{ weight: 34, reps: 3 }] }] }],
    }).templates[0]!.id;
    wrapper = mount(WorkoutEdit, { props: { id }, global: { stubs: { ExerciseSelector: true } } });
    await flushPromises();
    expect(wrapper.find('[data-testid="set-done"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="warmup-chip-0"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="rest-start-0"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="workout-times"]').exists()).toBe(false);
  });
});
