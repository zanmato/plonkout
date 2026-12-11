import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import PrimeVue from "primevue/config";
import Settings from "@/views/Settings.vue";
import { backend } from "../mocks/backend";
import { clearSettingsCache } from "@/api/data";

describe("Settings: first day of the week", () => {
  let wrapper: VueWrapper<any>;

  beforeEach(() => {
    // PrimeVue's select looks at the screen size
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    wrapper?.unmount();
    clearSettingsCache();
  });

  const mountSettings = async () => {
    wrapper = mount(Settings, { global: { plugins: [PrimeVue], stubs: { AccountSettings: true } } });
    await flushPromises();
  };
  const pick = async (label: string) => {
    const option = wrapper.find('[data-testid="week-start"]').findAll("button").find((b) => b.text() === label)!;
    await option.trigger("click");
    await flushPromises();
  };

  it("starts on Monday and saves Sunday", async () => {
    await mountSettings();
    expect(wrapper.vm.weekStart).toBe("monday");
    await pick("Sunday");
    expect(backend.settings.weekStart).toBe("sunday");
  });

  it("shows a saved Sunday and goes back to Monday", async () => {
    backend.seed({ settings: { weekStart: "sunday" } });
    await mountSettings();
    expect(wrapper.vm.weekStart).toBe("sunday");
    await pick("Monday");
    expect(backend.settings.weekStart).toBe("monday");
  });
});
