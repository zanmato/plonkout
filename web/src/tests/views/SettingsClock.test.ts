import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import PrimeVue from "primevue/config";
import Settings from "@/views/Settings.vue";
import { clearSettingsCache } from "@/api/data";
import { setClock } from "@/composables/useFormatLocale";
import { getLocalPref } from "@/utils/localPrefs";

describe("Settings: time format", () => {
  let wrapper: VueWrapper<any>;

  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    });
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));
  });

  afterEach(() => {
    setClock("auto");
    vi.unstubAllGlobals();
    wrapper?.unmount();
    clearSettingsCache();
  });

  it("follows the region until a clock is picked, and keeps it on this device", async () => {
    wrapper = mount(Settings, { global: { plugins: [PrimeVue], stubs: { AccountSettings: true } } });
    await flushPromises();
    const example = () => wrapper.find('[data-testid="clock-setting"]').element.nextElementSibling!.textContent!.trim();
    // The test browser is en-US
    expect(example()).toMatch(/^Times show as 6:30\sPM$/);

    const option = wrapper.find('[data-testid="clock-setting"]').findAll("button").find((b) => b.text() === "24 hour")!;
    await option.trigger("click");
    await flushPromises();
    expect(example()).toBe("Times show as 18:30");
    expect(getLocalPref("clock")).toBe("24");
  });
});
