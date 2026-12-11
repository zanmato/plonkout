import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import NeoHeader from "@/components/NeoHeader.vue";
import NeoButton from "@/components/NeoButton.vue";

// Every view's header must be one height, so going from the Log to a workout
// does not move the page. The bar has a fixed height and buttons in it use
// the shared header size, which nothing in a view may override.
const sources = import.meta.glob("../../{views,components}/**/*.vue", { query: "?raw", import: "default", eager: true }) as Record<
  string,
  string
>;

function headers(source: string): string[] {
  return [...source.matchAll(/<NeoHeader[\s\S]*?(?:\/>|<\/NeoHeader>)/g)].map((match) => match[0]);
}

describe("app header", () => {
  it("is a fixed height below the safe area", () => {
    const header = mount(NeoHeader, { props: { title: "A very long name that would wrap onto two lines" } }).find("header");
    expect(header.classes()).toEqual(expect.arrayContaining(["box-content!", "h-11", "safe-area-top-header"]));
    expect(header.classes().some((name) => name.startsWith("min-h"))).toBe(false);
  });

  it("only holds buttons of the shared header size", () => {
    const found: string[] = [];
    for (const [file, source] of Object.entries(sources)) {
      for (const header of headers(source)) {
        for (const [button] of header.matchAll(/<NeoButton[\s\S]*?>/g)) {
          found.push(file);
          expect(button, file).toContain('size="header"');
          // A size of its own would make the bar taller again
          expect(button, file).not.toMatch(/class="[^"]*\b(?:min-)?[wh]-\d|class="[^"]*\b(?:p|px|py)-\d/);
        }
        // Plain buttons would not follow the shared size
        expect(header, file).not.toMatch(/<button\b/);
      }
    }
    // The Log, Plan, Food, FoodGoal, Statistics, templates and the editor
    expect(new Set(found).size).toBeGreaterThanOrEqual(7);
  });

  it("makes header buttons 40px tall, square without text", () => {
    const icon = mount(NeoButton, { props: { size: "header" }, slots: { icon: "<span>add</span>" } });
    expect(icon.classes()).toEqual(expect.arrayContaining(["h-10", "w-10", "px-0!"]));
    const text = mount(NeoButton, { props: { size: "header" }, slots: { icon: "<span>flag</span>", default: "Goal" } });
    expect(text.classes()).toEqual(expect.arrayContaining(["h-10", "min-w-10", "px-3!"]));
    expect(text.classes()).not.toContain("w-10");
  });
});
