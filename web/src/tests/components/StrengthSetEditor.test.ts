import { afterEach, describe, it, expect, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import StrengthSetEditor from "@/components/StrengthSetEditor.vue";
import type { Target, WorkoutExercise, WorkoutSet } from "@/types/domain";

// The confetti library, loaded on the first record, firing on its own canvas
const confetti = vi.hoisted(() => vi.fn((_options: object) => Promise.resolve()));
vi.mock("canvas-confetti", () => ({ default: { create: () => confetti } }));

const target = (fields: Partial<Target> = {}): Target => ({
  id: "40000000-0000-4000-8000-000000000001",
  setType: "Top set",
  sets: 1,
  reps: 5,
  weight: 145,
  time: "",
  rpeMin: 8,
  rpeMax: 9,
  notes: "",
  arm: "",
  ...fields,
});

const emptySet = (fields: Partial<WorkoutSet> = {}): WorkoutSet => ({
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

const exercise = (fields: Partial<WorkoutExercise> = {}): WorkoutExercise => ({
  name: "Table Pull",
  muscleGroup: "Forearm",
  type: "strength",
  displayType: "reps",
  singleArm: false,
  intensity: null,
  sets: [emptySet()],
  ...fields,
});

function createWrapper(props: {
  set?: WorkoutSet;
  exercise?: WorkoutExercise;
  target?: Target | null;
  targetWeight?: number | null;
  trackDone?: boolean;
}) {
  const set = props.set ?? emptySet();
  return mount(StrengthSetEditor, {
    props: {
      set,
      exercise: props.exercise ?? exercise({ sets: [set] }),
      exerciseIndex: 0,
      setIndex: 0,
      setNumber: "1",
      weightUnit: "kg",
      maxPercentage: "",
      target: props.target,
      targetWeight: props.targetWeight,
      trackDone: props.trackDone ?? true,
    },
    global: { stubs: { Popover: true } },
  });
}

describe("StrengthSetEditor.vue with a plan target", () => {
  it("shows nothing of a plan without a target", () => {
    const wrapper = createWrapper({});
    expect(wrapper.find('[data-testid="set-target"]').exists()).toBe(false);
    const inputs = wrapper.findAll('input[type="number"]');
    expect(inputs[0]!.attributes("placeholder")).toBe("0");
    expect(inputs[1]!.attributes("placeholder")).toBe("0");
  });

  it("labels the set with what the target asks for", () => {
    const wrapper = createWrapper({ target: target(), targetWeight: 145 });
    expect(wrapper.find('[data-testid="set-target"]').text()).toContain("Top set · 145 kg × 5 · RPE 8 to 9");
  });

  it("labels an off arm set with its own weight", () => {
    const wrapper = createWrapper({ target: target(), targetWeight: 119.5 });
    expect(wrapper.find('[data-testid="set-target"]').text()).toContain("Top set · 119.5 kg × 5");
  });

  it("offers the nearest weight only a little under the planned one", async () => {
    const offered = (weight: number | null) =>
      createWrapper({ set: emptySet({ weight }), target: target({ weight: 37.5 }), targetWeight: 37.5 })
        .find('[data-testid="set-nearest"]');
    expect(offered(null).exists()).toBe(false);
    expect(offered(37.5).exists()).toBe(false);
    // Rounding is no reason, the plan counts it as met already
    expect(offered(37).exists()).toBe(false);
    expect(offered(30).exists()).toBe(false);

    const nearest = offered(36.25);
    expect(nearest.text()).toContain("Nearest to 37.5 kg here");
    expect(nearest.attributes("aria-pressed")).toBe("false");
    await nearest.trigger("click");
    const wrapper = createWrapper({ set: emptySet({ weight: 36.25, nearest: true }), target: target({ weight: 37.5 }), targetWeight: 37.5 });
    expect(wrapper.find('[data-testid="set-nearest"]').attributes("aria-pressed")).toBe("true");
    await wrapper.find('[data-testid="set-nearest"]').trigger("click");
    expect(wrapper.emitted("update:nearest")).toEqual([[false]]);
  });

  it("uses the target as placeholders while nothing is logged", () => {
    const wrapper = createWrapper({ target: target(), targetWeight: 145 });
    const inputs = wrapper.findAll('input[type="number"]');
    expect(inputs[0]!.attributes("placeholder")).toBe("145");
    expect(inputs[1]!.attributes("placeholder")).toBe("5");
  });

  it("fills the set as planned and ticks it off in one tap", async () => {
    const wrapper = createWrapper({ target: target(), targetWeight: 119.5 });
    await wrapper.find('[data-testid="as-planned"]').trigger("click");
    expect(wrapper.emitted("update:weight")).toEqual([[119.5]]);
    expect(wrapper.emitted("update:reps")).toEqual([[5]]);
    expect(wrapper.emitted("toggleDone")).toHaveLength(1);
  });

  it("fills the time of a planned hold", async () => {
    const hold = exercise({ displayType: "time" });
    const wrapper = createWrapper({
      exercise: hold,
      target: target({ reps: null, time: "0:30", weight: 20 }),
      targetWeight: 20,
    });
    expect(wrapper.find('input[type="text"]').attributes("placeholder")).toBe("0:30");
    await wrapper.find('[data-testid="as-planned"]').trigger("click");
    expect(wrapper.emitted("update:weight")).toEqual([[20]]);
    expect(wrapper.emitted("update:time")).toEqual([["0:30"]]);
    expect(wrapper.emitted("toggleDone")).toHaveLength(1);
  });

  it("keeps what was logged and fills only the rest", async () => {
    const logged = emptySet({ weight: 140 });
    const wrapper = createWrapper({ set: logged, target: target(), targetWeight: 145 });
    await wrapper.find('[data-testid="as-planned"]').trigger("click");
    expect(wrapper.emitted("update:weight")).toBeUndefined();
    expect(wrapper.emitted("update:reps")).toEqual([[5]]);
    expect(wrapper.emitted("toggleDone")).toHaveLength(1);
  });

  it("shows a done set as Done and undoes it without touching the values", async () => {
    const done = emptySet({ weight: 145, reps: 5, done: true });
    const wrapper = createWrapper({ set: done, target: target(), targetWeight: 145 });
    expect(wrapper.find('[data-testid="as-planned"]').exists()).toBe(false);
    const button = wrapper.find('[data-testid="set-done"]');
    expect(button.text()).toContain("Done");
    expect(button.attributes("aria-pressed")).toBe("true");
    await button.trigger("click");
    expect(wrapper.emitted("toggleDone")).toHaveLength(1);
    expect(wrapper.emitted("update:weight")).toBeUndefined();
  });

  it("has no buttons to tick off in a template", () => {
    const wrapper = createWrapper({ target: target(), targetWeight: 145, trackDone: false });
    expect(wrapper.find('[data-testid="as-planned"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="set-done"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="hold-toggle"]').exists()).toBe(false);
  });
});

describe("StrengthSetEditor.vue ticking off and set types", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("has no Done button on a set without a target", () => {
    for (const set of [emptySet({}), emptySet({ weight: 20, reps: 8 })]) {
      const wrapper = createWrapper({ set });
      expect(wrapper.find('[data-testid="set-done"]').exists()).toBe(false);
      expect(wrapper.find('[data-testid="as-planned"]').exists()).toBe(false);
    }
  });

  it("opens the set types from the keyboard", async () => {
    const wrapper = createWrapper({});
    const badge = wrapper.find('[data-testid="set-badge"]');
    expect(badge.attributes("aria-haspopup")).toBe("dialog");
    await badge.trigger("keydown", { key: "ContextMenu" });
    await badge.trigger("keydown", { key: "F10", shiftKey: true });
    await badge.trigger("keydown", { key: "F10" });
    expect(wrapper.emitted("pickSetType")).toHaveLength(2);
  });

  it("flips warm up on a tap and opens the set types on a long press", async () => {
    vi.useFakeTimers();
    const wrapper = createWrapper({});
    const badge = wrapper.find('[data-testid="set-badge"]');

    await badge.trigger("pointerdown");
    vi.advanceTimersByTime(100);
    await badge.trigger("pointerup");
    await badge.trigger("click");
    expect(wrapper.emitted("toggleSetType")).toHaveLength(1);
    expect(wrapper.emitted("pickSetType")).toBeUndefined();

    await badge.trigger("pointerdown");
    vi.advanceTimersByTime(450);
    await badge.trigger("pointerup");
    await badge.trigger("click");
    expect(wrapper.emitted("pickSetType")).toHaveLength(1);
    expect(wrapper.emitted("toggleSetType")).toHaveLength(1);
  });

  it("colors the badge by set type and hints RPE 10 for a set to failure", () => {
    const failure = createWrapper({ set: emptySet({ type: "failure" }) });
    expect(failure.find('[data-testid="set-badge"]').classes()).toContain("bg-red-500");
    expect(failure.findAll('input[type="number"]')[2]!.attributes("placeholder")).toBe("10");
    const drop = createWrapper({ set: emptySet({ type: "drop" }) });
    expect(drop.find('[data-testid="set-badge"]').classes()).toContain("bg-sky-300");
  });

  it("times a hold and writes it into the set", async () => {
    vi.useFakeTimers();
    const hold = exercise({ displayType: "time" });
    const wrapper = createWrapper({
      exercise: hold,
      target: target({ reps: null, time: "0:20", weight: 25 }),
      targetWeight: 25,
    });
    await wrapper.find('[data-testid="hold-toggle"]').trigger("click");
    expect(wrapper.find('[data-testid="hold-elapsed"]').exists()).toBe(true);

    vi.advanceTimersByTime(10_000);
    await wrapper.vm.$nextTick();
    expect(wrapper.find('[data-testid="hold-elapsed"]').text()).toBe("0:10");
    expect(wrapper.find('[data-testid="hold-progress"] div').attributes("style")).toContain("width: 50%");

    vi.advanceTimersByTime(12_000);
    await wrapper.find('[data-testid="hold-toggle"]').trigger("click");
    expect(wrapper.emitted("update:time")).toEqual([["0:22"]]);
    expect(wrapper.emitted("toggleDone")).toHaveLength(1);
    expect(wrapper.find('[data-testid="hold-elapsed"]').exists()).toBe(false);
  });
});

describe("StrengthSetEditor.vue confetti for a record", () => {
  afterEach(() => {
    confetti.mockClear();
    vi.useRealTimers();
  });

  /** Types into the weight or reps field, as the parent then updates the set */
  const type = async (wrapper: ReturnType<typeof createWrapper>, field: "weight" | "reps", value: number | null) => {
    const input = wrapper.findAll('input[type="number"]')[field === "weight" ? 0 : 1]!;
    (input.element as HTMLInputElement).value = value === null ? "" : String(value);
    await input.trigger("input");
    await wrapper.setProps({ set: { ...wrapper.props("set"), [field]: value } });
  };
  const settle = async () => {
    vi.advanceTimersByTime(600);
    await flushPromises();
  };

  it("bursts once both values are in and the typing settles", async () => {
    vi.useFakeTimers();
    const wrapper = createWrapper({});
    // A record the workout was opened with, or that history loading revealed, is no news
    await wrapper.setProps({ set: emptySet({ weight: 100, reps: 5 }), isRepRecord: true });
    await settle();
    expect(confetti).not.toHaveBeenCalled();
    await wrapper.setProps({ set: emptySet(), isRepRecord: false });

    // The star shows for a weight alone, the burst waits for the reps
    await type(wrapper, "weight", 100);
    await wrapper.setProps({ isWeightRecord: true });
    await settle();
    expect(confetti).not.toHaveBeenCalled();

    // Typing 1, then 10, bursts only after the pause, once
    await type(wrapper, "reps", 1);
    vi.advanceTimersByTime(300);
    await type(wrapper, "reps", 10);
    vi.advanceTimersByTime(300);
    await flushPromises();
    expect(confetti).not.toHaveBeenCalled();
    await settle();
    expect(confetti).toHaveBeenCalledTimes(1);
    expect(confetti).toHaveBeenCalledWith(
      expect.objectContaining({
        particleCount: 80,
        spread: 90,
        startVelocity: 30,
        gravity: 0.7,
        decay: 0.92,
        drift: 0,
        ticks: 160,
        scalar: 1.1,
        disableForReducedMotion: true,
        colors: expect.arrayContaining(["#a855f7", "#f97316", "#ffffff"]),
      }),
    );

    // Still a record while typing on, also as the other kind of record
    await type(wrapper, "weight", 102.5);
    await wrapper.setProps({ isRepRecord: true, isWeightRecord: false });
    await settle();
    expect(confetti).toHaveBeenCalledTimes(1);

    // No longer one, then one again, and leaving the set does not wait
    await wrapper.setProps({ isRepRecord: false });
    await type(wrapper, "weight", 105);
    await wrapper.setProps({ isWeightRecord: true });
    await wrapper.trigger("focusout");
    await flushPromises();
    expect(confetti).toHaveBeenCalledTimes(2);
  });

  it("bursts for a first time, just as the star shows", async () => {
    vi.useFakeTimers();
    const wrapper = createWrapper({});
    await type(wrapper, "weight", 20);
    await type(wrapper, "reps", 8);
    await wrapper.setProps({ isWeightRecord: true });
    await settle();
    expect(confetti).toHaveBeenCalledTimes(1);
  });

  it("bursts at once for As planned", async () => {
    const wrapper = createWrapper({ target: target(), targetWeight: 145 });
    await wrapper.find('[data-testid="as-planned"]').trigger("click");
    await wrapper.setProps({ set: emptySet({ weight: 145, reps: 5, done: true }), isWeightRecord: true });
    await flushPromises();
    expect(confetti).toHaveBeenCalledTimes(1);
  });

  it("never bursts in a template", async () => {
    vi.useFakeTimers();
    const wrapper = createWrapper({ trackDone: false });
    await type(wrapper, "weight", 100);
    await type(wrapper, "reps", 5);
    await wrapper.setProps({ isWeightRecord: true });
    await settle();
    expect(confetti).not.toHaveBeenCalled();
  });
});
