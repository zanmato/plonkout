import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import DumbbellLoader from "@/components/DumbbellLoader.vue";

describe("DumbbellLoader.vue", () => {
  it("draws the dumbbell's 43 dots on its body and says it is loading", () => {
    const wrapper = mount(DumbbellLoader);
    const status = wrapper.find('[role="status"]');
    // Read once, from the hidden text inside the status, not also from a label
    expect(status.attributes("aria-label")).toBeUndefined();
    expect(status.text()).toBe("Loading...");
    expect(wrapper.find(".sr-only").text()).toBe("Loading...");
    const svg = wrapper.find("svg");
    expect(svg.attributes("aria-hidden")).toBe("true");
    expect(svg.attributes("width")).toBe("120");
    expect(wrapper.findAll("circle")).toHaveLength(43);
    expect(wrapper.findAll(".fill rect")).toHaveLength(7);
    // Each dot knows how high it sits, for the sweep
    const heights = wrapper.findAll("circle").map((dot) => Number(dot.element.style.getPropertyValue("--y")));
    expect(Math.min(...heights)).toBe(0);
    expect(Math.max(...heights)).toBe(1);
  });

  it("takes a size and a label", () => {
    const wrapper = mount(DumbbellLoader, { props: { size: 64, label: "Loading statistics..." } });
    expect(wrapper.find("svg").attributes("height")).toBe("64");
    expect(wrapper.find('[role="status"]').text()).toBe("Loading statistics...");
  });
});
