import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import { useDelayedFlag } from "@/composables/useDelayedFlag";

describe("useDelayedFlag", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("shows nothing for work quicker than the delay", async () => {
    const busy = ref(false);
    const visible = useDelayedFlag(busy, { delay: 300, minVisible: 500 });

    busy.value = true;
    await nextTick();
    vi.advanceTimersByTime(200);
    busy.value = false;
    await nextTick();
    vi.advanceTimersByTime(1000);

    expect(visible.value).toBe(false);
  });

  it("turns on after the delay and stays on for the minimum", async () => {
    const busy = ref(false);
    const visible = useDelayedFlag(busy, { delay: 300, minVisible: 500 });

    busy.value = true;
    await nextTick();
    vi.advanceTimersByTime(300);
    expect(visible.value).toBe(true);

    vi.advanceTimersByTime(50);
    busy.value = false;
    await nextTick();
    expect(visible.value).toBe(true);

    vi.advanceTimersByTime(449);
    expect(visible.value).toBe(true);
    vi.advanceTimersByTime(1);
    expect(visible.value).toBe(false);
  });

  it("turns off at once when the work outlasted the minimum", async () => {
    const busy = ref(false);
    const visible = useDelayedFlag(busy, { delay: 300, minVisible: 500 });

    busy.value = true;
    await nextTick();
    vi.advanceTimersByTime(1000);
    busy.value = false;
    await nextTick();

    expect(visible.value).toBe(false);
  });

  it("stays on through work that starts again while it is held", async () => {
    const busy = ref(false);
    const visible = useDelayedFlag(busy, { delay: 300, minVisible: 500 });

    busy.value = true;
    await nextTick();
    vi.advanceTimersByTime(300);
    busy.value = false;
    await nextTick();
    vi.advanceTimersByTime(100);
    busy.value = true;
    await nextTick();
    vi.advanceTimersByTime(2000);

    expect(visible.value).toBe(true);
  });
});
