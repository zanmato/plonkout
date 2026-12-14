import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import DumbbellLoader from "@/components/DumbbellLoader.vue";
import { DOTS, RECTS, dumbbellStill, dumbbellSvg } from "@/utils/dumbbellShape";

describe("the splash", () => {
  it("draws the same dumbbell as the loader", () => {
    const splash = document.createElement("div");
    splash.innerHTML = dumbbellSvg(120);
    const loader = mount(DumbbellLoader).find("svg").element;

    const shape = (svg: Element) => ({
      viewBox: svg.getAttribute("viewBox"),
      rects: [...svg.querySelectorAll(".fill rect")].map((r) => ["x", "y", "width", "height"].map((a) => Number(r.getAttribute(a)))),
      dots: [...svg.querySelectorAll("circle")].map((c) => [
        Number(c.getAttribute("cx")),
        Number(c.getAttribute("cy")),
        Number((c as SVGElement).style.getPropertyValue("--y")),
      ]),
    });
    expect(shape(splash.querySelector("svg")!)).toEqual(shape(loader));
    expect(splash.querySelector("svg")!.getAttribute("class")).toBe("pk-loader");
  });

  it("draws a still of its first frame for iOS's launch screen", () => {
    const svg = new DOMParser().parseFromString(dumbbellStill(240), "image/svg+xml").documentElement;
    expect(svg.getAttribute("width")).toBe("240");
    expect(svg.querySelectorAll("rect")).toHaveLength(RECTS.length);
    const dots = [...svg.querySelectorAll("circle")];
    expect(dots).toHaveLength(DOTS.length);
    // The sweep starts at the bottom plate, so only its dots are lit a little
    const opacity = dots.map((dot) => Number(dot.getAttribute("fill-opacity")));
    expect(Math.min(...opacity)).toBe(0.45);
    expect(opacity[DOTS.findIndex(([, , y]) => y === 0)]).toBeCloseTo(0.56);
  });
});
