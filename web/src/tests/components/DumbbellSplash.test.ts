import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import DumbbellLoader from "@/components/DumbbellLoader.vue";
import { dumbbellSvg } from "@/utils/dumbbellShape";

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
});
