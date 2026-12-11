import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { flushPromises } from "@vue/test-utils";
import { backend } from "../mocks/backend";
import { formatRest, loadRestSettings, useRestTimer } from "@/composables/useRestTimer";

describe("useRestTimer", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-12-11T17:00:00Z") });
    const items = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => items.set(key, value),
      removeItem: (key: string) => items.delete(key),
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("counts down from the exercise's rest length and stores the end time", () => {
    const rest = useRestTimer();
    rest.start("Bench Press", "Set 2");
    expect(rest.active.value).toBe(true);
    expect(rest.remaining.value).toBe(120);
    const stored = JSON.parse(localStorage.getItem("plonkout.rest")!);
    expect(stored).toMatchObject({ total: 120, exercise: "Bench Press", next: "Set 2" });
    expect(stored.endsAt).toBe(Date.now() + 120_000);

    vi.advanceTimersByTime(30_000);
    expect(rest.remaining.value).toBe(90);
    expect(rest.progress.value).toBeCloseTo(0.25);
  });

  it("adds and takes off time, and skips", () => {
    const rest = useRestTimer();
    rest.start("Bench Press", "", 60);
    rest.adjust(15);
    expect(rest.remaining.value).toBe(75);
    rest.adjust(-15);
    rest.adjust(-15);
    expect(rest.remaining.value).toBe(45);
    rest.adjust(-60);
    expect(rest.active.value).toBe(false);

    rest.start("Bench Press", "", 60);
    rest.skip();
    expect(rest.active.value).toBe(false);
    expect(localStorage.getItem("plonkout.rest")).toBeNull();
  });

  it("goes by the clock, so a locked phone wakes up to the right time", () => {
    const rest = useRestTimer();
    rest.start("Plank", "", 90);
    // Timers do not run while the screen is locked, the clock does
    vi.setSystemTime(Date.now() + 40_000);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(rest.remaining.value).toBe(50);

    vi.setSystemTime(Date.now() + 60_000);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(rest.active.value).toBe(false);
  });

  it("vibrates and notifies when rest ends, if asked to", async () => {
    const vibrate = vi.fn();
    Object.defineProperty(navigator, "vibrate", { value: vibrate, configurable: true });
    const shown = vi.fn();
    vi.stubGlobal(
      "Notification",
      Object.assign(function (title: string, options: unknown) {
        shown(title, options);
      }, { permission: "granted" }),
    );
    backend.seed({ settings: { restNotify: true, restSeconds: 60 } });
    await loadRestSettings();

    const rest = useRestTimer();
    rest.start("Wrist Curl");
    expect(rest.remaining.value).toBe(60);
    vi.advanceTimersByTime(60_000);
    await flushPromises();
    expect(rest.active.value).toBe(false);
    expect(vibrate).toHaveBeenCalled();
    expect(shown).toHaveBeenCalledWith("Rest is over", expect.objectContaining({ body: "Wrist Curl" }));
  });

  it("remembers a rest length per exercise", async () => {
    backend.seed({ settings: {} });
    await loadRestSettings();
    const rest = useRestTimer();
    rest.start("Bench Press");
    vi.advanceTimersByTime(10_000);
    await rest.setExerciseRest(180);
    expect(rest.state.total).toBe(180);
    expect(rest.remaining.value).toBe(170);
    expect(rest.restFor("Bench Press")).toBe(180);
    expect(rest.restFor("Plank")).toBe(120);
    expect(backend.settings.restByExercise).toEqual({ "Bench Press": 180 });
  });

  it("writes m:ss", () => {
    expect(formatRest(90)).toBe("1:30");
    expect(formatRest(0)).toBe("0:00");
  });
});
