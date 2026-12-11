import { afterEach, describe, it, expect, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import RestBar from "@/components/RestBar.vue";
import { useRestTimer } from "@/composables/useRestTimer";
import { backend } from "../mocks/backend";

describe("RestBar.vue", () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  it("shows only while resting, with time left and the controls", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-11T17:00:00Z") });
    const rest = useRestTimer();
    const wrapper = mount(RestBar, { attachTo: document.body });
    expect(wrapper.find('[data-testid="rest-bar"]').exists()).toBe(false);

    rest.start("Bench Press", "Top set · 100 kg × 3", 120);
    await flushPromises();
    expect(wrapper.find('[data-testid="rest-remaining"]').text()).toBe("2:00");

    await wrapper.find('[data-testid="rest-plus"]').trigger("click");
    expect(wrapper.find('[data-testid="rest-remaining"]').text()).toBe("2:15");
    await wrapper.find('[data-testid="rest-minus"]').trigger("click");
    vi.advanceTimersByTime(30_000);
    await flushPromises();
    expect(wrapper.find('[data-testid="rest-remaining"]').text()).toBe("1:30");

    await wrapper.find('[data-testid="rest-skip"]').trigger("click");
    expect(wrapper.find('[data-testid="rest-bar"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it("opens the rest sheet, where the exercise's rest length is picked", async () => {
    backend.seed({ settings: {} });
    const rest = useRestTimer();
    rest.start("Bench Press", "Top set · 100 kg × 3", 120);
    const wrapper = mount(RestBar, { attachTo: document.body });
    await wrapper.find('[data-testid="rest-open"]').trigger("click");
    const sheet = document.querySelector('[data-testid="rest-sheet"]')!;
    expect(sheet.textContent).toContain("Rest for Bench Press");
    expect(document.querySelector('[data-testid="rest-next"]')!.textContent).toContain("Top set · 100 kg × 3");

    (document.querySelector('[data-testid="rest-preset-180"]') as HTMLElement).click();
    await flushPromises();
    expect(rest.state.total).toBe(180);
    expect(backend.settings.restByExercise).toEqual({ "Bench Press": 180 });

    // Skipping in the sheet ends rest and closes it
    (document.querySelector('[data-testid="rest-sheet-skip"]') as HTMLElement).click();
    await flushPromises();
    expect(document.querySelector('[data-testid="rest-sheet"]')).toBeNull();
    wrapper.unmount();
  });
});
